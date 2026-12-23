"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { modoLocal } from "@/servidor/bd";
import { ErrorPartida, borrarPartida, borrarTodo, cargarPartida, guardarOpciones } from "@/servidor/partidas";
import type { Tema, Velocidad } from "@/servidor/indicePartidas";

function soloLocal() {
  if (!modoLocal()) throw new Error("Solo disponible en el modo local.");
}

function volver(ruta: string, aviso: { ok?: string; error?: string }): never {
  revalidatePath("/", "layout");
  redirect(`${ruta}?${new URLSearchParams(aviso as Record<string, string>).toString()}`);
}

/** Ejecuta la acción y devuelve el mensaje de error que debe leer el jugador, o null si ha ido bien. */
async function motivoDeFallo(accion: () => Promise<unknown>): Promise<string | null> {
  try {
    await accion();
    return null;
  } catch (e) {
    if (e instanceof ErrorPartida) return e.message;
    console.error("Error con las partidas guardadas:", e);
    return `No se ha podido completar: ${e instanceof Error ? e.message : String(e)}`;
  }
}

export async function cargar(f: FormData): Promise<void> {
  soloLocal();
  const error = await motivoDeFallo(() => cargarPartida(String(f.get("id") ?? "")));
  if (error) volver("/partidas", { error });
  revalidatePath("/", "layout");
  redirect("/inicio");
}

export async function borrar(f: FormData): Promise<void> {
  soloLocal();
  const origen = f.get("origen") === "opciones" ? "/opciones" : "/partidas";
  let nombre = "";
  const error = await motivoDeFallo(async () => {
    nombre = await borrarPartida(String(f.get("id") ?? ""), String(f.get("confirmacion") ?? ""));
  });
  volver(origen, error ? { error } : { ok: `Borrada: ${nombre}.` });
}

export async function borrarTodosLosDatos(f: FormData): Promise<void> {
  soloLocal();
  const error = await motivoDeFallo(() => borrarTodo(String(f.get("confirmacion") ?? "")));
  volver("/opciones", error ? { error } : { ok: "Todo borrado. El juego está como recién instalado." });
}

const TEMAS: Tema[] = ["sistema", "claro", "oscuro"];
const VELOCIDADES: Velocidad[] = ["lenta", "normal", "rapida"];

export async function cambiarOpciones(f: FormData): Promise<void> {
  soloLocal();
  guardarOpciones({
    tema: TEMAS.find((t) => t === f.get("tema")) ?? "sistema",
    velocidadDirecto: VELOCIDADES.find((v) => v === f.get("velocidadDirecto")) ?? "normal",
  });
  volver("/opciones", { ok: "Opciones guardadas." });
}
