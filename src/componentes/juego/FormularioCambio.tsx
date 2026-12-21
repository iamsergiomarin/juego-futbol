"use client";

import { useState } from "react";
import { ordenPartidoDirecto } from "@/app/(juego)/acciones";
import type { JugadorDirecto } from "@/servidor/directo";

/** Cambio de jugador: al elegir quién sale, el banquillo pone primero a los de su puesto. */
export function FormularioCambio({ titulares, banquillo, quedan }: { titulares: JugadorDirecto[]; banquillo: JugadorDirecto[]; quedan: number }) {
  const ordenados = [...titulares].sort((a, b) => b.cansancio - a.cansancio);
  const [sale, setSale] = useState(ordenados[0]?.id ?? "");
  const puesto = titulares.find((j) => j.id === sale)?.posicion;
  const mismoPuesto = banquillo.filter((j) => j.posicion === puesto);
  const otros = banquillo.filter((j) => j.posicion !== puesto);
  const sinCambios = quedan <= 0 || banquillo.length === 0;

  return (
    <form action={ordenPartidoDirecto} className="grid gap-2 border-t border-borde px-5 py-4 text-sm">
      <input type="hidden" name="tipo" value="cambio" />
      <p className="text-xs text-suave">{quedan > 0 ? `Puedes hacer ${quedan} cambio${quedan === 1 ? "" : "s"} más.` : "Sin cambios disponibles."}</p>
      <select name="sale" aria-label="Sale" value={sale} onChange={(e) => setSale(e.target.value)} disabled={sinCambios} className="rounded-lg border border-borde bg-fondo px-2 py-1.5">
        {ordenados.map((j) => (
          <option key={j.id} value={j.id}>
            Sale: {j.nombre} ({j.posicion}, cansancio {Math.round(j.cansancio * 100)} %)
          </option>
        ))}
      </select>
      <select name="entra" aria-label="Entra" disabled={sinCambios} className="rounded-lg border border-borde bg-fondo px-2 py-1.5" key={sale}>
        {mismoPuesto.map((j) => (
          <option key={j.id} value={j.id}>
            Entra: {j.nombre} ({j.posicion})
          </option>
        ))}
        {otros.length > 0 ? (
          <optgroup label={mismoPuesto.length === 0 ? `No hay suplente de ${puesto}: otros puestos` : "Otros puestos"}>
            {otros.map((j) => (
              <option key={j.id} value={j.id}>
                Entra: {j.nombre} ({j.posicion})
              </option>
            ))}
          </optgroup>
        ) : null}
      </select>
      <button type="submit" disabled={sinCambios} className="justify-self-start rounded-full border border-cesped px-4 py-1.5 font-semibold text-cesped hover:bg-cesped-suave disabled:opacity-40">
        Hacer el cambio
      </button>
    </form>
  );
}
