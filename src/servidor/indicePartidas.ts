import fs from "node:fs";
import path from "node:path";

/**
 * Índice de partidas del modo local: qué partidas hay en el ordenador, cuál se jugó la última y las opciones.
 *
 * La partida «original» (la única que existía hasta la versión 0.14) vive en DATOS_LOCALES y no se mueve de ahí.
 * Las demás van cada una en su carpeta dentro de `<DATOS_LOCALES>-partidas`, junto al fichero `partidas.json`.
 */

export const ORIGINAL = "original";

export type Tema = "sistema" | "claro" | "oscuro";
export type Velocidad = "lenta" | "normal" | "rapida";

export interface Opciones {
  tema: Tema;
  velocidadDirecto: Velocidad;
}

export const OPCIONES_POR_DEFECTO: Opciones = { tema: "sistema", velocidadDirecto: "normal" };

export interface ResumenPartida {
  club: string;
  corto: string;
  manager: string;
  colorPrincipal: string;
  colorSecundario: string;
  division: string;
  grupo: number;
  temporada: number;
  jornada: number;
  jornadas: number;
}

export interface Partida {
  id: string;
  /** Último momento en que se abrió (ISO). */
  jugada: string;
  /** Datos para la lista; null si la carpeta se ha encontrado sin índice y todavía no se ha abierto. */
  resumen: ResumenPartida | null;
}

export interface Indice {
  ultima: string | null;
  /** La carpeta original ya se ha mirado y no tenía partida, o se ha borrado. */
  sinOriginal: boolean;
  opciones: Opciones;
  partidas: Partida[];
}

const memoria = globalThis as unknown as { __indicePartidas?: Indice };

function base(): string {
  const carpeta = process.env.DATOS_LOCALES;
  if (!carpeta) throw new Error("DATOS_LOCALES no está definido: no hay base de datos local.");
  return carpeta;
}

const enMemoria = () => base() === "memoria";
const carpetaPartidas = () => `${base().replace(/[\\/]+$/, "")}-partidas`;
const fichero = () => path.join(/*turbopackIgnore: true*/ carpetaPartidas(), "partidas.json");
const vacio = (): Indice => ({ ultima: null, sinOriginal: false, opciones: { ...OPCIONES_POR_DEFECTO }, partidas: [] });

/** Carpeta de una partida. Solo admite identificadores creados por el juego: nunca sale de su sitio. */
export function carpetaDe(id: string): string {
  if (id === ORIGINAL) return base();
  if (!/^p-[0-9a-f]{12}$/.test(id)) throw new Error("Esa partida no existe.");
  return path.join(/*turbopackIgnore: true*/ carpetaPartidas(), id);
}

export function hayDatosEn(id: string): boolean {
  return !enMemoria() && fs.existsSync(path.join(/*turbopackIgnore: true*/ carpetaDe(id), "PG_VERSION"));
}

export function leerIndice(): Indice {
  if (enMemoria()) return structuredClone((memoria.__indicePartidas ??= vacio()));
  let indice = vacio();
  if (fs.existsSync(fichero())) {
    try {
      const leido = JSON.parse(fs.readFileSync(fichero(), "utf8")) as Partial<Indice>;
      indice = { ...indice, ...leido, opciones: { ...OPCIONES_POR_DEFECTO, ...leido.opciones }, partidas: Array.isArray(leido.partidas) ? leido.partidas : [] };
    } catch (e) {
      console.error("El índice de partidas estaba dañado; se rehace con las carpetas que hay:", e);
    }
  }
  // Las carpetas mandan: ni partidas que ya no están, ni carpetas con datos que falten en la lista.
  indice.partidas = indice.partidas.filter((p) => hayDatosEn(p.id));
  if (fs.existsSync(carpetaPartidas())) {
    for (const id of fs.readdirSync(carpetaPartidas())) {
      if (!/^p-[0-9a-f]{12}$/.test(id) || !hayDatosEn(id) || indice.partidas.some((p) => p.id === id)) continue;
      indice.partidas.push({ id, jugada: fs.statSync(carpetaDe(id)).mtime.toISOString(), resumen: null });
    }
  }
  if (!indice.sinOriginal && hayDatosEn(ORIGINAL) && !indice.partidas.some((p) => p.id === ORIGINAL)) {
    indice.partidas.push({ id: ORIGINAL, jugada: fs.statSync(base()).mtime.toISOString(), resumen: null });
  }
  indice.partidas.sort((a, b) => b.jugada.localeCompare(a.jugada));
  if (!indice.partidas.some((p) => p.id === indice.ultima)) indice.ultima = indice.partidas[0]?.id ?? null;
  return indice;
}

export function guardarIndice(indice: Indice): void {
  if (enMemoria()) {
    memoria.__indicePartidas = structuredClone(indice);
    return;
  }
  fs.mkdirSync(carpetaPartidas(), { recursive: true });
  // Primero a un temporal: si el ordenador se apaga a medias, el índice anterior sigue entero.
  const temporal = `${fichero()}.tmp`;
  fs.writeFileSync(temporal, JSON.stringify(indice, null, 2));
  fs.renameSync(temporal, fichero());
}

/** Opciones guardadas. Si algo falla al leerlas, las de siempre: nunca impiden abrir el juego. */
export function leerOpciones(): Opciones {
  if (!process.env.DATOS_LOCALES) return OPCIONES_POR_DEFECTO;
  try {
    return leerIndice().opciones;
  } catch {
    return OPCIONES_POR_DEFECTO;
  }
}
