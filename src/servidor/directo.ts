import type { PGlite, Transaction } from "@electric-sql/pglite";
import { destinoDirecto, reproducirDirecto, type OrdenRegistrada } from "@/dominio/directo";
import type { EquipoPartido, EventoPartido, Lado, Mentalidad, Orden, Presion, ResultadoPartido } from "@/motor";
import { bdLocal } from "./bd";
import { equipoParaPartido } from "./plantilla";

type Consulta = PGlite | Transaction;

export class ErrorDirecto extends Error {}

interface FilaDirecto {
  partido_id: string;
  lado: Lado;
  semilla: number;
  local: EquipoPartido;
  visitante: EquipoPartido;
  ordenes: OrdenRegistrada[];
  minuto: number;
}

export interface JugadorDirecto {
  id: string;
  nombre: string;
  posicion: "POR" | "DEF" | "MED" | "DEL";
  cansancio: number;
}

export interface VistaDirecto {
  minuto: number;
  terminado: boolean;
  lado: Lado;
  local: string;
  visitante: string;
  goles: [number, number];
  tiros: [number, number];
  posesion: [number, number];
  xg: [number, number];
  eventos: EventoPartido[];
  titulares: JugadorDirecto[];
  banquillo: JugadorDirecto[];
  mentalidad: Mentalidad;
  presion: Presion;
  cambios: number;
  maximoCambios: number;
  pendientes: number;
  cambiosPendientes: number;
}

async function fila(bd: Consulta, clubId: string): Promise<FilaDirecto | null> {
  return (
    (
      await bd.query<FilaDirecto>(
        `select partido_id, lado, semilla::float8 as semilla, local, visitante, ordenes, minuto::int as minuto from partidos_directo where club_id = $1`,
        [clubId],
      )
    ).rows[0] ?? null
  );
}

export async function hayDirecto(bd: Consulta, clubId: string): Promise<boolean> {
  return (await fila(bd, clubId)) !== null;
}

/** Prepara el partido del mánager en la jornada que toca. Si ya hay uno empezado, lo mantiene. */
export async function iniciarDirecto(clubId: string): Promise<void> {
  const bd = await bdLocal();
  await bd.transaction(async (tx) => {
    if (await fila(tx, clubId)) return;
    const p = (
      await tx.query<{ id: string; local: string; visitante: string; semilla: number }>(
        `select p.id, p.local_id as local, p.visitante_id as visitante, p.semilla::float8 as semilla
           from partidos p
          where p.temporada_id = (select id from temporadas where actual) and p.competicion in ('liga', 'playoff') and p.estado <> 'finalizado'
            and (p.local_id = $1 or p.visitante_id = $1)
            and p.jornada = (select min(jornada) from partidos where temporada_id = p.temporada_id and competicion in ('liga', 'playoff') and estado <> 'finalizado')`,
        [clubId],
      )
    ).rows[0];
    if (!p) throw new ErrorDirecto("Tu club no juega en la próxima jornada.");
    const local = (await equipoParaPartido(tx, p.local)).equipo;
    const visitante = (await equipoParaPartido(tx, p.visitante)).equipo;
    await tx.query(
      "insert into partidos_directo (partido_id, club_id, lado, semilla, local, visitante) values ($1, $2, $3, $4, $5::jsonb, $6::jsonb)",
      [p.id, clubId, p.local === clubId ? "local" : "visitante", p.semilla, JSON.stringify(local), JSON.stringify(visitante)],
    );
  });
}

export async function vistaDirecto(bd: Consulta, clubId: string): Promise<VistaDirecto | null> {
  const f = await fila(bd, clubId);
  if (!f) return null;
  const sim = reproducirDirecto(f.local, f.visitante, f.semilla, f.ordenes, f.minuto);
  const r = sim.resultado();
  const foto = sim.instantanea(f.lado);
  return {
    minuto: sim.minuto,
    terminado: sim.terminado,
    lado: f.lado,
    local: f.local.nombre,
    visitante: f.visitante.nombre,
    goles: r.goles,
    tiros: r.tiros,
    posesion: r.posesion,
    xg: r.xg,
    eventos: r.eventos,
    titulares: foto.titulares,
    banquillo: foto.banquillo,
    mentalidad: foto.tactica.mentalidad,
    presion: foto.tactica.presion,
    cambios: foto.cambios,
    maximoCambios: foto.maximoCambios,
    pendientes: foto.pendientes,
    cambiosPendientes: foto.cambiosPendientes,
  };
}

/** Avanza el partido. Se detiene si cae un gol, para que el mánager pueda reaccionar. */
export async function avanzarDirecto(clubId: string, destino: "minuto" | "descanso" | "final", n = 1): Promise<void> {
  const bd = await bdLocal();
  await bd.transaction(async (tx) => {
    const f = await fila(tx, clubId);
    if (!f) throw new ErrorDirecto("No hay ningún partido en directo.");
    if (f.minuto >= 90) return;
    const hasta = destinoDirecto(f.minuto, destino, n);
    const sim = reproducirDirecto(f.local, f.visitante, f.semilla, f.ordenes, hasta, destino !== "minuto", f.minuto);
    await tx.query("update partidos_directo set minuto = $2 where club_id = $1", [clubId, sim.minuto]);
  });
}

/** Una orden del mánager: se guarda con el minuto actual y se aplica en la siguiente interrupción del juego. */
export async function ordenarDirecto(clubId: string, orden: Orden): Promise<void> {
  const bd = await bdLocal();
  await bd.transaction(async (tx) => {
    const f = await fila(tx, clubId);
    if (!f) throw new ErrorDirecto("No hay ningún partido en directo.");
    if (f.minuto >= 90) throw new ErrorDirecto("El partido ha terminado.");
    if (orden.tipo === "cambio") {
      const foto = reproducirDirecto(f.local, f.visitante, f.semilla, f.ordenes, f.minuto).instantanea(f.lado);
      if (foto.cambios + foto.cambiosPendientes >= foto.maximoCambios) throw new ErrorDirecto(`Ya has agotado los ${foto.maximoCambios} cambios.`);
      if (!foto.titulares.some((j) => j.id === orden.saleId)) throw new ErrorDirecto("Ese jugador ya no está en el campo.");
      if (!foto.banquillo.some((j) => j.id === orden.entraId)) throw new ErrorDirecto("Ese jugador ya no está en el banquillo.");
    }
    const registro: OrdenRegistrada = { minuto: f.minuto, lado: f.lado, orden };
    await tx.query("update partidos_directo set ordenes = ordenes || $2::jsonb where club_id = $1", [clubId, JSON.stringify([registro])]);
  });
}

/**
 * Si el partido de este club ya se ha empezado a ver en directo, devuelve su resultado completo
 * (lo que falte se juega con las órdenes dadas) para que la jornada lo use en vez de simularlo de nuevo.
 */
export async function resultadoDirecto(tx: Transaction, partidoId: string): Promise<{ equipos: [EquipoPartido, EquipoPartido]; resultado: ResultadoPartido } | null> {
  const f = (
    await tx.query<FilaDirecto>(
      "select partido_id, lado, semilla::float8 as semilla, local, visitante, ordenes, minuto::int as minuto from partidos_directo where partido_id = $1",
      [partidoId],
    )
  ).rows[0];
  if (!f) return null;
  const sim = reproducirDirecto(f.local, f.visitante, f.semilla, f.ordenes, 90);
  return { equipos: [f.local, f.visitante], resultado: sim.resultado() };
}
