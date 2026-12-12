/**
 * Cada club tiene un rival de siempre dentro de su grupo. Se emparejan los clubes por orden de
 * identificador: 1.º con 2.º, 3.º con 4.º… Es estable en toda la temporada y no depende del azar.
 */
export function rivalDe(idsDelGrupo: string[], clubId: string): string | null {
  const ordenados = [...idsDelGrupo].sort();
  const i = ordenados.indexOf(clubId);
  if (i < 0) return null;
  return ordenados[i % 2 === 0 ? i + 1 : i - 1] ?? null;
}

export function esDerbi(idsDelGrupo: string[], a: string, b: string): boolean {
  return rivalDe(idsDelGrupo, a) === b;
}

export function textoResultadoDerbi(resultado: "G" | "E" | "P", rival: string): [string, string] {
  if (resultado === "G") return [`Derbi ganado a ${rival}`, `La ciudad es tuya esta noche. La plantilla vuela y la grada no deja de cantar.`];
  if (resultado === "P") return [`Derbi perdido ante ${rival}`, `Duele más que cualquier otra derrota. El vestuario está tocado y la afición pide respuestas.`];
  return [`Tablas en el derbi con ${rival}`, `Ninguno cedió. El derbi se queda sin vencedor, pero con ganas de revancha.`];
}
