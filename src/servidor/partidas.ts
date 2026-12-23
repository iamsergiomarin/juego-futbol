import { randomBytes } from "node:crypto";
import fs from "node:fs";
import { abrirPartida, cerrarBd, partidaAbierta } from "./bd";
import { cabeceraClub, estadoTemporada, managerLocal } from "./consultas";
import { ORIGINAL, carpetaDe, guardarIndice, leerIndice, type Opciones, type Partida, type ResumenPartida } from "./indicePartidas";
import { crearPartidaLocal, type DatosClubNuevo } from "./mundo";

/** Partidas guardadas del modo local: lista, cargar, crear y borrar. El juego guarda solo, tras cada acción. */

export class ErrorPartida extends Error {}

export interface EstadoPartidas {
  ultima: Partida | null;
  partidas: Partida[];
}

/** Lo que se enseña de la partida abierta en las listas; null si esa base de datos aún no tiene club. */
async function resumenAbierta(): Promise<ResumenPartida | null> {
  const manager = await managerLocal();
  if (!manager) return null;
  const [club, temporada] = await Promise.all([cabeceraClub(manager.clubId), estadoTemporada()]);
  if (!club) return null;
  return {
    club: club.nombre,
    corto: club.corto,
    manager: manager.nombre,
    colorPrincipal: club.colorPrincipal,
    colorSecundario: club.colorSecundario,
    division: club.division,
    grupo: club.grupo,
    temporada: temporada?.numero ?? 1,
    jornada: temporada?.jugadas ?? 0,
    jornadas: temporada?.total ?? 0,
  };
}

/** Pone al día en el índice los datos de la partida abierta. */
async function anotarAbierta(jugada?: string): Promise<void> {
  const id = partidaAbierta();
  const resumen = await resumenAbierta();
  const indice = leerIndice();
  const p = indice.partidas.find((x) => x.id === id);
  if (!resumen) {
    if (id !== ORIGINAL) return;
    // La carpeta original existe pero nadie llegó a fundar un club en ella: no es una partida.
    indice.sinOriginal = true;
    indice.partidas = indice.partidas.filter((x) => x.id !== ORIGINAL);
    if (indice.ultima === ORIGINAL) indice.ultima = indice.partidas[0]?.id ?? null;
  } else if (p) {
    p.resumen = resumen;
    if (jugada) p.jugada = jugada;
  } else {
    indice.partidas.push({ id, resumen, jugada: jugada ?? new Date().toISOString() });
    if (id === ORIGINAL) indice.sinOriginal = false;
  }
  if (resumen && jugada) indice.ultima = id;
  guardarIndice(indice);
}

/** Partidas guardadas, de la más reciente a la más antigua. */
export async function listarPartidas(): Promise<EstadoPartidas> {
  let indice = leerIndice();
  if (indice.partidas.length > 0) {
    try {
      await anotarAbierta();
    } catch (e) {
      // Una partida que no se puede abrir no debe impedir ver el menú ni cargar las demás.
      console.error("No se ha podido leer la última partida:", e);
    }
    indice = leerIndice();
  }
  return { partidas: indice.partidas, ultima: indice.partidas.find((p) => p.id === indice.ultima) ?? null };
}

function buscar(id: string): Partida {
  const p = leerIndice().partidas.find((x) => x.id === id);
  if (!p) throw new ErrorPartida("Esa partida ya no está en este ordenador.");
  return p;
}

export async function cargarPartida(id: string): Promise<void> {
  buscar(id);
  // Antes de cambiar, se anota por dónde va la que estaba abierta.
  if (partidaAbierta() !== id) await anotarAbierta().catch((e) => console.error("Al anotar la partida anterior:", e));
  try {
    await abrirPartida(id);
    if (!(await managerLocal())) throw new ErrorPartida("Esa partida no llegó a crearse del todo. Puedes borrarla.");
    await anotarAbierta(new Date().toISOString());
  } catch (e) {
    await cerrarBd();
    if (e instanceof ErrorPartida) throw e;
    console.error("Al cargar la partida:", e);
    throw new ErrorPartida(`No se ha podido abrir la partida: ${e instanceof Error ? e.message : String(e)}`);
  }
}

/** Crea una partida nueva en su propia carpeta, sin tocar las demás, y la deja abierta. */
export async function nuevaPartida(datos: DatosClubNuevo, semilla?: number): Promise<string> {
  if (leerIndice().partidas.length > 0) await anotarAbierta().catch((e) => console.error("Al anotar la partida anterior:", e));
  const id = `p-${randomBytes(6).toString("hex")}`;
  try {
    await abrirPartida(id);
    await crearPartidaLocal(datos, semilla);
    await anotarAbierta(new Date().toISOString());
    return id;
  } catch (e) {
    await cerrarBd();
    borrarCarpeta(id);
    throw e;
  }
}

function borrarCarpeta(id: string): void {
  // En Windows los ficheros pueden tardar un instante en soltarse al cerrar la base de datos.
  fs.rmSync(carpetaDe(id), { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}

async function eliminar(id: string): Promise<void> {
  if (partidaAbierta() === id) await cerrarBd();
  borrarCarpeta(id);
  const indice = leerIndice();
  indice.partidas = indice.partidas.filter((p) => p.id !== id);
  if (id === ORIGINAL) indice.sinOriginal = true;
  if (indice.ultima === id) indice.ultima = indice.partidas[0]?.id ?? null;
  guardarIndice(indice);
}

const igual = (a: string, b: string) => a.trim().toLocaleLowerCase("es") === b.trim().toLocaleLowerCase("es");

/** Lo que hay que escribir para borrar una partida: el nombre de su club. */
export function textoConfirmacion(p: Partida): string {
  return p.resumen?.club ?? "BORRAR";
}

/** Borra una partida para siempre. Exige haber escrito el nombre del club. */
export async function borrarPartida(id: string, confirmacion: string): Promise<string> {
  const p = buscar(id);
  if (!igual(confirmacion, textoConfirmacion(p))) throw new ErrorPartida(`No se ha borrado nada: para confirmar hay que escribir «${textoConfirmacion(p)}».`);
  await eliminar(id);
  return p.resumen?.club ?? "La partida";
}

/** Borra todas las partidas y devuelve las opciones a su estado inicial. */
export async function borrarTodo(confirmacion: string): Promise<number> {
  if (!igual(confirmacion, "BORRAR TODO")) throw new ErrorPartida("No se ha borrado nada: para confirmar hay que escribir «BORRAR TODO».");
  const { partidas } = leerIndice();
  for (const p of partidas) await eliminar(p.id);
  await cerrarBd();
  guardarIndice({ ultima: null, sinOriginal: true, partidas: [], opciones: { tema: "sistema", velocidadDirecto: "normal" } });
  return partidas.length;
}

export function guardarOpciones(opciones: Opciones): void {
  guardarIndice({ ...leerIndice(), opciones });
}
