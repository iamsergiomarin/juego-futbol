import type { PGlite, Transaction } from "@electric-sql/pglite";
import type { Rng } from "@/motor";
import { VESTUARIO } from "@/dominio/reglas";
import { rivalDe } from "@/dominio/rivalidad";
import {
  ambienteVestuario,
  IGNORAR,
  limitarMoral,
  resolverDecision,
  sortearDecision,
  textoAmbiente,
  type Decision,
  type JugadorVestuario,
  type Opcion,
  type TipoDecision,
} from "@/dominio/vestuario";
import { bdLocal } from "./bd";
import { movimiento } from "./liga";
import { publicarNoticia } from "./noticias";

type Consulta = PGlite | Transaction;

export class ErrorVestuario extends Error {}

export interface DecisionClub {
  id: number;
  tipo: TipoDecision;
  titulo: string;
  texto: string;
  opciones: Opcion[];
  estado: "pendiente" | "resuelta";
  elegida: string | null;
  resultado: string | null;
  jornada: number | null;
}

async function jugadoresVestuario(bd: Consulta, clubId: string): Promise<JugadorVestuario[]> {
  const { rows } = await bd.query<JugadorVestuario>(
    `select id, nombre, apellido, personalidad, moral, media::float8 as media, salario::float8 as salario, jornadas_lesion > 0 as lesionado
       from jugadores where club_id = $1 and ficha = 'primer_equipo' and not retirado`,
    [clubId],
  );
  return rows;
}

async function temporadaActual(bd: Consulta): Promise<number | null> {
  return (await bd.query<{ id: number }>("select id from temporadas where actual")).rows[0]?.id ?? null;
}

/** Clubes con mánager (en el modo local, uno). Los bots no tienen vestuario que gestionar. */
async function clubesConManager(bd: Consulta): Promise<string[]> {
  return (await bd.query<{ id: string }>("select id from clubes where manager_id is not null")).rows.map((r) => r.id);
}

/** Tras pasar un día o jugar una jornada puede surgir una decisión. Máximo dos pendientes a la vez. */
export async function generarDecisiones(tx: Transaction, rng: Rng, ocasion: "dia" | "jornada", jornada: number | null): Promise<void> {
  const temporada = await temporadaActual(tx);
  for (const clubId of await clubesConManager(tx)) {
    const pendientes = (await tx.query<{ tipo: TipoDecision; jugador_id: string | null; otro_id: string | null }>(
      "select tipo, jugador_id, otro_id from decisiones_club where club_id = $1 and estado = 'pendiente'", [clubId])).rows;
    if (pendientes.length >= VESTUARIO.maximoPendientes) continue;
    if (rng() >= (ocasion === "dia" ? VESTUARIO.probabilidadDia : VESTUARIO.probabilidadJornada)) continue;
    const racha = (
      await tx.query<{ r: string }>(
        `select case when (p.local_id = $1) = (p.goles_local > p.goles_visitante) and p.goles_local <> p.goles_visitante then 'G'
                     when p.goles_local = p.goles_visitante then 'E' else 'P' end as r
           from partidos p
          where (p.local_id = $1 or p.visitante_id = $1) and p.estado = 'finalizado' and p.competicion = 'liga'
          order by p.inicio desc limit 3`,
        [clubId],
      )
    ).rows.map((x) => x.r);
    const jugadores = await jugadoresVestuario(tx, clubId);
    const proximo = ocasion === "jornada" ? await proximoRival(tx, clubId) : undefined;
    const decision = sortearDecision(rng, jugadores, {
      proximo,
      racha,
      pendientes: pendientes.map((p) => p.tipo),
      implicados: pendientes.flatMap((p) => [p.jugador_id, p.otro_id]).filter((x): x is string => x != null),
    });
    if (!decision) continue;
    await guardarDecision(tx, clubId, temporada, jornada, decision);
    await publicarNoticia(tx, clubId, "vestuario", decision.titulo, "Hay una decisión esperándote en el vestuario.", jornada);
  }
}

/** El rival del próximo partido de liga y si es el derbi del club. */
async function proximoRival(bd: Consulta, clubId: string): Promise<{ nombre: string; derbi: boolean } | undefined> {
  const p = (
    await bd.query<{ rival: string; nombre: string; grupo: number | null }>(
      `select case when p.local_id = $1 then p.visitante_id else p.local_id end::text as rival, r.nombre, p.grupo_id as grupo
         from partidos p join clubes r on r.id = case when p.local_id = $1 then p.visitante_id else p.local_id end
        where (p.local_id = $1 or p.visitante_id = $1) and p.competicion = 'liga' and p.estado <> 'finalizado'
        order by p.jornada limit 1`,
      [clubId],
    )
  ).rows[0];
  if (!p) return undefined;
  const ids = (await bd.query<{ id: string }>("select id::text as id from clubes where grupo_id = $1", [p.grupo])).rows.map((r) => r.id);
  return { nombre: p.nombre, derbi: rivalDe(ids, clubId) === p.rival };
}

async function guardarDecision(tx: Transaction, clubId: string, temporada: number | null, jornada: number | null, d: Decision): Promise<void> {
  await tx.query(
    `insert into decisiones_club (club_id, temporada_id, jornada, tipo, jugador_id, otro_id, titulo, texto, opciones)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)`,
    [clubId, temporada, jornada, d.tipo, d.jugadorId, d.otroId, d.titulo, d.texto, JSON.stringify(d.opciones)],
  );
}

async function aplicar(tx: Transaction, clubId: string, id: number, opcion: string): Promise<string> {
  const fila = (
    await tx.query<{ tipo: TipoDecision; jugador_id: string | null; otro_id: string | null; jornada: number | null }>(
      "select tipo, jugador_id, otro_id, jornada from decisiones_club where id = $1 and club_id = $2 and estado = 'pendiente' for update",
      [id, clubId],
    )
  ).rows[0];
  if (!fila) throw new ErrorVestuario("Esta decisión ya está resuelta.");
  const jugadores = await jugadoresVestuario(tx, clubId);
  const por = new Map(jugadores.map((j) => [j.id, j]));
  const mejores = [...jugadores].sort((a, b) => b.media - a.media).map((j) => j.id).filter((x) => x !== fila.jugador_id);
  const efectos = resolverDecision(fila.tipo, opcion, fila.jugador_id ? (por.get(fila.jugador_id) ?? null) : null, fila.otro_id ? (por.get(fila.otro_id) ?? null) : null, mejores);

  const delta = new Map<string, number>();
  for (const m of efectos.moral) delta.set(m.jugadorId, (delta.get(m.jugadorId) ?? 0) + m.delta);
  if (efectos.moralPlantilla !== 0) for (const j of jugadores) delta.set(j.id, (delta.get(j.id) ?? 0) + efectos.moralPlantilla);
  for (const [jugadorId, d] of delta) {
    const actual = por.get(jugadorId)?.moral;
    if (actual != null) await tx.query("update jugadores set moral = $2 where id = $1", [jugadorId, limitarMoral(actual + d)]);
  }
  if (efectos.subidaSalario) {
    await tx.query("update jugadores set salario = round(salario * (1 + $2::numeric / 100) / 500) * 500 where id = $1", [efectos.subidaSalario.jugadorId, efectos.subidaSalario.porcentaje]);
  }
  if (efectos.popularidad) await tx.query("update clubes set popularidad = greatest(0, least(100, popularidad + $2)) where id = $1", [clubId, efectos.popularidad]);
  if (efectos.confianza) await tx.query("update clubes set confianza_directiva = greatest(0, least(100, confianza_directiva + $2)) where id = $1", [clubId, efectos.confianza]);
  if (efectos.dinero !== 0) {
    const t = await temporadaActual(tx);
    if (t != null) await movimiento(tx, clubId, t, fila.jornada, efectos.conceptoDinero ?? "Vestuario", efectos.dinero);
  }
  await tx.query("update decisiones_club set estado = 'resuelta', elegida = $2, resultado = $3 where id = $1", [id, opcion, efectos.resultado]);
  return efectos.resultado;
}

/** El mánager decide. Devuelve lo que ha pasado, para mostrárselo. */
export async function decidirEnVestuario(clubId: string, id: number, opcion: string): Promise<string> {
  const bd = await bdLocal();
  return bd.transaction(async (tx) => {
    const fila = (await tx.query<{ opciones: Opcion[] }>("select opciones from decisiones_club where id = $1 and club_id = $2", [id, clubId])).rows[0];
    if (!fila) throw new ErrorVestuario("No existe esa decisión.");
    if (!fila.opciones.some((o) => o.id === opcion)) throw new ErrorVestuario("Esa opción no es válida.");
    return aplicar(tx, clubId, id, opcion);
  });
}

/** Lo que no se decide antes del partido se resuelve como si se hubiera ignorado. */
export async function resolverCaducadas(tx: Transaction): Promise<void> {
  for (const clubId of await clubesConManager(tx)) {
    const ids = (await tx.query<{ id: number }>("select id::int as id from decisiones_club where club_id = $1 and estado = 'pendiente' order by id", [clubId])).rows;
    for (const { id } of ids) {
      const resultado = await aplicar(tx, clubId, id, IGNORAR);
      await publicarNoticia(tx, clubId, "vestuario", "Decisión sin respuesta", resultado);
    }
  }
}

export interface DatosVestuario {
  ambiente: number;
  textoAmbiente: string;
  pendientes: DecisionClub[];
  historial: DecisionClub[];
  plantilla: (JugadorVestuario & { posicion: string })[];
}

export async function datosVestuario(bd: Consulta, clubId: string): Promise<DatosVestuario> {
  const { rows } = await bd.query<DecisionClub>(
    `select id::int as id, tipo, titulo, texto, opciones, estado, elegida, resultado, jornada
       from decisiones_club where club_id = $1 order by id desc limit 30`,
    [clubId],
  );
  const jugadores = (
    await bd.query<JugadorVestuario & { posicion: string }>(
      `select id, nombre, apellido, personalidad, moral, media::float8 as media, salario::float8 as salario, jornadas_lesion > 0 as lesionado, posicion
         from jugadores where club_id = $1 and ficha = 'primer_equipo' and not retirado order by moral asc, media desc`,
      [clubId],
    )
  ).rows;
  const ambiente = ambienteVestuario(jugadores);
  return {
    ambiente,
    textoAmbiente: textoAmbiente(ambiente),
    pendientes: rows.filter((r) => r.estado === "pendiente").reverse(),
    historial: rows.filter((r) => r.estado === "resuelta").slice(0, 10),
    plantilla: jugadores,
  };
}

export async function decisionesPendientes(bd: Consulta, clubId: string): Promise<number> {
  return (await bd.query<{ n: number }>("select count(*)::int as n from decisiones_club where club_id = $1 and estado = 'pendiente'", [clubId])).rows[0].n;
}
