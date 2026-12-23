"use client";

import { useId, useState } from "react";
import { BotonEnviar } from "./Botones";

/** Borrado en dos pasos: se despliega y hay que escribir el texto exacto para que el botón se active. */
export function Confirmar({
  accion,
  boton,
  aviso,
  texto,
  ocultos = {},
}: {
  accion: (f: FormData) => Promise<void>;
  boton: string;
  aviso: string;
  texto: string;
  ocultos?: Record<string, string>;
}) {
  const [abierto, setAbierto] = useState(false);
  const [escrito, setEscrito] = useState("");
  const id = useId();
  const coincide = escrito.trim().toLocaleLowerCase("es") === texto.trim().toLocaleLowerCase("es");

  if (!abierto) {
    return (
      <button type="button" onClick={() => setAbierto(true)} className="rounded-full border border-borde px-4 py-2 text-sm font-semibold text-rival hover:bg-rival-suave">
        {boton}
      </button>
    );
  }
  return (
    <form action={accion} className="w-full rounded-xl bg-rival-suave p-4">
      {Object.entries(ocultos).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <p className="text-sm text-texto">{aviso}</p>
      <label htmlFor={id} className="mt-3 block text-sm font-semibold">
        Escribe «{texto}» para confirmar
      </label>
      <div className="mt-1.5 flex flex-wrap gap-2">
        <input
          id={id}
          name="confirmacion"
          value={escrito}
          onChange={(e) => setEscrito(e.target.value)}
          autoComplete="off"
          autoFocus
          className="min-w-0 flex-1 basis-56 rounded-lg border border-borde bg-fondo px-3 py-2 text-sm"
        />
        <fieldset disabled={!coincide} className="contents">
          <BotonEnviar texto={boton} enviando="Borrando…" className="rounded-full bg-rival px-4 py-2 text-sm font-semibold text-white dark:text-black" />
        </fieldset>
        <button type="button" onClick={() => { setAbierto(false); setEscrito(""); }} className="rounded-full px-4 py-2 text-sm font-semibold hover:underline">
          Cancelar
        </button>
      </div>
    </form>
  );
}
