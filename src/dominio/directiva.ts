/**
 * La directiva fija un objetivo de posición según la fuerza del club frente a su grupo,
 * y al acabar la temporada premia o castiga el resultado.
 */
import { DIRECTIVA } from "./reglas";

export type Veredicto = "superado" | "cumplido" | "fallado";

/** Objetivo (acabar entre los N primeros) a partir del puesto del club por fuerza de plantilla (1 = el más fuerte). */
export function objetivoPorFuerza(puestoPorFuerza: number, equipos: number): number {
  const n = Math.ceil(puestoPorFuerza * 0.8);
  return Math.max(2, Math.min(equipos - 4, n));
}

export function textoObjetivo(objetivo: number): string {
  if (objetivo <= 2) return `Pelear por el ascenso: acabar entre los ${objetivo} primeros`;
  if (objetivo <= 5) return `Entrar en la zona de playoff: acabar entre los ${objetivo} primeros`;
  return `Acabar entre los ${objetivo} primeros`;
}

export function veredicto(posicion: number, objetivo: number): Veredicto {
  if (posicion <= Math.max(1, objetivo - DIRECTIVA.margenSuperado)) return "superado";
  return posicion <= objetivo ? "cumplido" : "fallado";
}

export function confianzaTras(confianza: number, v: Veredicto): number {
  return Math.max(0, Math.min(100, confianza + DIRECTIVA.confianza[v]));
}

/** Cómo va la temporada respecto al objetivo, para la tarjeta de Inicio. */
export function situacion(posicion: number, objetivo: number): "dentro" | "al_limite" | "fuera" {
  if (posicion <= objetivo - 1) return "dentro";
  return posicion === objetivo ? "al_limite" : "fuera";
}

export function textoConfianza(confianza: number): string {
  if (confianza >= 80) return "La directiva está encantada";
  if (confianza >= 60) return "La directiva confía en el proyecto";
  if (confianza >= 40) return "La directiva espera resultados";
  if (confianza >= 20) return "La directiva está preocupada";
  return "La directiva se plantea un cambio en el banquillo";
}
