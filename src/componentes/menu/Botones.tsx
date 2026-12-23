"use client";

import { useSyncExternalStore } from "react";
import { useFormStatus } from "react-dom";

const sinCambios = () => () => {};

/** Cierra el programa. Solo aparece en la aplicación de escritorio: una pestaña del navegador no puede cerrarse sola. */
export function BotonSalir({ className }: { className: string }) {
  const escritorio = useSyncExternalStore(sinCambios, () => navigator.userAgent.includes("Electron"), () => false);
  if (!escritorio) return null;
  return (
    <button type="button" onClick={() => window.close()} className={className}>
      Salir
    </button>
  );
}

/** Botón de envío que avisa mientras trabaja: abrir una partida puede tardar unos segundos. */
export function BotonEnviar({ texto, enviando, className }: { texto: string; enviando: string; className: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={`${className} disabled:opacity-60`}>
      {pending ? enviando : texto}
    </button>
  );
}
