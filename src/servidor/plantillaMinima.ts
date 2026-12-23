import type { Transaction } from "@electric-sql/pglite";
import { crearRng, semillaAleatoria, type Posicion, type Rng } from "@/motor";
import { salarioPedido } from "@/dominio/mercado";
import { PLANTILLA, division, type NivelDivision } from "@/dominio/reglas";
import { bdLocal } from "./bd";
import { crearJugador, insertarJugadores } from "./mundo";
import { publicarNoticia } from "./noticias";

const POSICIONES: Posicion[] = ["POR", "DEF", "MED", "DEL"];

interface Contexto {
  numero: number;
  inicio: string;
  division: NivelDivision;
}

async function contexto(tx: Transaction, clubId: string): Promise<Contexto> {
  return (
    await tx.query<Contexto>(
      `select t.numero, to_char(t.inicio, 'YYYY-MM-DD') as inicio,
              coalesce((select g.division from clubes c join grupos g on g.id = c.grupo_id where c.id = $1), 5)::int as division
         from temporadas t where t.actual`,
      [clubId],
    )
  ).rows[0];
}

/** Puestos que faltan para llegar al reparto indicado, contando los jugadores con ficha del primer equipo. */
async function puestosQueFaltan(tx: Transaction, clubId: string, reparto: Record<Posicion, number>): Promise<{ total: number; faltan: Posicion[] }> {
  const filas = (
    await tx.query<{ posicion: Posicion; n: number }>(
      "select posicion, count(*)::int as n from jugadores where club_id = $1 and ficha = 'primer_equipo' and not retirado group by posicion",
      [clubId],
    )
  ).rows;
  const hay = (pos: Posicion) => filas.find((f) => f.posicion === pos)?.n ?? 0;
  const total = filas.reduce((a, f) => a + f.n, 0);
  const objetivo = POSICIONES.reduce((a, pos) => a + reparto[pos], 0);
  const faltan = POSICIONES.flatMap((pos) => Array<Posicion>(Math.max(0, reparto[pos] - hay(pos))).fill(pos));
  // Si sobra gente en una línea, se cubren solo las plazas que faltan en total (los porteros, los primeros).
  return { total, faltan: faltan.slice(0, Math.max(0, objetivo - total)) };
}

async function crearJovenes(tx: Transaction, rng: Rng, clubId: string, c: Contexto, puestos: Posicion[], nivel: number, contratoHasta: number): Promise<void> {
  const inicio = new Date(`${c.inicio}T12:00:00Z`);
  const nuevos = puestos.map((pos) => ({
    ...crearJugador(rng, pos, nivel, inicio, c.numero, c.division, PLANTILLA.edadJovenesDeUrgencia),
    contratoHasta,
  }));
  await insertarJugadores(tx, clubId, nuevos);
}

async function ponerDorsales(tx: Transaction, clubId: string): Promise<void> {
  const sin = (await tx.query<{ id: string }>("select id from jugadores where club_id = $1 and dorsal is null and not retirado order by media desc", [clubId])).rows;
  for (const j of sin) {
    await tx.query(
      `update jugadores set dorsal = (select min(n) from generate_series(2, 99) n
          where n <> 13 and not exists (select 1 from jugadores where club_id = $2 and dorsal = n)) where id = $1`,
      [j.id, clubId],
    );
  }
}

/**
 * El primer equipo del mánager nunca baja del mínimo de fichas. Si los contratos vencidos o las retiradas lo dejan corto,
 * el club retiene una temporada a los que acaban de quedar libres (primero los últimos en irse y los mejores) y completa
 * con jóvenes. Devuelve cuántos jugadores ha sumado de cada tipo.
 */
export async function completarPlantillaManager(tx: Transaction, rng: Rng, clubId: string): Promise<{ retenidos: number; jovenes: number }> {
  const { faltan } = await puestosQueFaltan(tx, clubId, PLANTILLA.repartoMinimo);
  if (faltan.length === 0) return { retenidos: 0, jovenes: 0 };
  const c = await contexto(tx, clubId);

  // Un agente libre con contrato vencido solo puede venir del club del mánager: los bots renuevan siempre.
  const exjugadores = (
    await tx.query<{ id: string; nombre: string; posicion: Posicion; media: number; salario: number; personalidad: string }>(
      `select id, nombre || ' ' || apellido as nombre, posicion, media::float8 as media, salario::float8 as salario, personalidad
         from jugadores where club_id is null and not retirado and contrato_hasta < $1 order by contrato_hasta desc, media desc`,
      [c.numero],
    )
  ).rows;
  const retenidos: string[] = [];
  const sinCubrir: Posicion[] = [];
  for (const pos of faltan) {
    const i = exjugadores.findIndex((j) => j.posicion === pos);
    if (i < 0) {
      sinCubrir.push(pos);
      continue;
    }
    const [j] = exjugadores.splice(i, 1);
    await tx.query(
      `update jugadores set club_id = $2, ficha = 'primer_equipo', contrato_hasta = $3, salario = $4, dorsal = null, precio_venta = null where id = $1`,
      [j.id, clubId, c.numero, salarioPedido(j, c.division)],
    );
    retenidos.push(j.nombre);
  }
  if (sinCubrir.length > 0) {
    const media = (await tx.query<{ m: number | null }>("select avg(media)::float8 as m from jugadores where club_id = $1 and not retirado", [clubId])).rows[0].m;
    await crearJovenes(tx, rng, clubId, c, sinCubrir, (media ?? division(c.division).mediaTipica) * PLANTILLA.nivelJovenesDeUrgencia, c.numero);
  }
  await ponerDorsales(tx, clubId);
  await tx.query("update clubes set planteamiento = null where id = $1", [clubId]);

  const partes = [
    retenidos.length > 0 ? `Siguen una temporada más: ${retenidos.join(", ")}.` : "",
    sinCubrir.length > 0 ? `${sinCubrir.length === 1 ? "Sube un joven" : `Suben ${sinCubrir.length} jóvenes`} para completar la plantilla.` : "",
  ].filter(Boolean);
  await publicarNoticia(tx, clubId, "contrato", `El club completa la plantilla hasta ${PLANTILLA.minimoDisponibles} jugadores`,
    `${partes.join(" ")} Sus contratos terminan esta temporada: renueva a los que quieras conservar.`, null);
  return { retenidos: retenidos.length, jovenes: sinCubrir.length };
}

/** Los bots reponen con jóvenes de su nivel las bajas por retirada, para no quedarse sin gente con los años. */
export async function completarPlantillaBot(tx: Transaction, rng: Rng, clubId: string): Promise<number> {
  const { faltan } = await puestosQueFaltan(tx, clubId, PLANTILLA.repartoBot);
  if (faltan.length === 0) return 0;
  const c = await contexto(tx, clubId);
  const media = (await tx.query<{ m: number | null }>("select avg(media)::float8 as m from jugadores where club_id = $1 and not retirado", [clubId])).rows[0].m;
  await crearJovenes(tx, rng, clubId, c, faltan, media ?? division(c.division).mediaTipica, c.numero + 2);
  await ponerDorsales(tx, clubId);
  return faltan.length;
}

/** Repara al abrir las partidas que se quedaron sin plantilla y los directos guardados con un equipo incompleto. */
export async function asegurarPlantilla(clubId: string): Promise<void> {
  const bd = await bdLocal();
  await bd.transaction(async (tx) => {
    const { retenidos, jovenes } = await completarPlantillaManager(tx, crearRng(semillaAleatoria()), clubId);
    await tx.query(
      `delete from partidos_directo where club_id = $1
         and ($2 or jsonb_array_length(local->'titulares') < 11 or jsonb_array_length(visitante->'titulares') < 11)`,
      [clubId, retenidos + jovenes > 0],
    );
  });
}
