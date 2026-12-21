"use client";

import { useFormStatus } from "react-dom";
import { avanzarDia, avanzarJornadas, empezarDirecto } from "@/app/(juego)/acciones";

function Boton({ texto }: { texto: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="rounded-full bg-cesped px-5 py-2.5 text-sm font-semibold text-white transition-opacity disabled:opacity-60 dark:text-black"
    >
      {pending ? "Jugando…" : texto}
    </button>
  );
}

/**
 * Avance del calendario. En el modo local el jugador juega la jornada cuando quiere, de una en una.
 * En el online nadie la adelanta: los partidos se disputan a su hora para todos.
 */
export function BotonesJornada({ local, cuando, texto = "Jugar la jornada" }: { local: boolean; cuando?: string; texto?: string }) {
  if (!local) {
    return <p className="text-sm text-suave first-letter:uppercase">{cuando ? `Se juega ${cuando}` : "Se juega a su hora"}, como para todos los clubes.</p>;
  }
  return (
    <form action={avanzarJornadas}>
      <Boton texto={texto} />
    </form>
  );
}

/** Pasa un día de entrenamiento sin jugar el partido. */
export function PasarDia() {
  return (
    <form action={avanzarDia}>
      <button type="submit" className="rounded-full border border-cesped px-4 py-2 text-sm font-semibold text-cesped hover:bg-cesped-suave">
        Pasar al siguiente día
      </button>
    </form>
  );
}

/** Entra a ver el partido del mánager en directo, con cambios y táctica. */
export function VerEnDirecto({ enCurso }: { enCurso: boolean }) {
  return (
    <form action={empezarDirecto}>
      <button type="submit" className="rounded-full border border-albero px-4 py-2 text-sm font-semibold text-albero hover:bg-albero/10">
        {enCurso ? "Volver al directo" : "Verlo en directo"}
      </button>
    </form>
  );
}
