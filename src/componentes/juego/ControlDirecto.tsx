"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { avanzarPartidoDirecto } from "@/app/(juego)/acciones";

const boton = "rounded-full border border-borde px-3.5 py-1.5 text-sm font-semibold hover:bg-fondo disabled:opacity-40";

/** Mando del partido: seguirlo minuto a minuto, saltar al descanso o al final. Se para solo cuando cae un gol. */
export function ControlDirecto({ minuto, terminado, pausa = 900 }: { minuto: number; terminado: boolean; /** Milisegundos por minuto de juego. */ pausa?: number }) {
  const router = useRouter();
  const [jugando, setJugando] = useState(false);
  const [ocupado, empezar] = useTransition();

  useEffect(() => {
    if (!jugando || terminado) return;
    const t = setTimeout(() => {
      empezar(async () => {
        await avanzarPartidoDirecto("minuto", 1);
        router.refresh();
      });
    }, pausa);
    return () => clearTimeout(t);
  }, [jugando, terminado, minuto, router, pausa]);

  function saltar(destino: "minuto" | "descanso" | "final", n = 1) {
    setJugando(false);
    empezar(async () => {
      await avanzarPartidoDirecto(destino, n);
      router.refresh();
    });
  }

  if (terminado) return <p className="text-sm font-semibold text-cesped">Final del partido.</p>;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={() => setJugando((j) => !j)} className="rounded-full bg-cesped px-5 py-2 text-sm font-semibold text-white dark:text-black">
        {jugando ? "Pausar" : "Seguir el partido"}
      </button>
      <button type="button" disabled={ocupado} onClick={() => saltar("minuto", 5)} className={boton}>
        +5 minutos
      </button>
      <button type="button" disabled={ocupado || minuto >= 45} onClick={() => saltar("descanso")} className={boton}>
        Hasta el descanso
      </button>
      <button type="button" disabled={ocupado} onClick={() => saltar("final")} className={boton}>
        Hasta el final
      </button>
    </div>
  );
}
