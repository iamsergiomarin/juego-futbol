import Link from "next/link";
import { redirect } from "next/navigation";
import { Escudo } from "@/componentes/Escudo";
import { Aviso } from "@/componentes/juego/Aviso";
import { BotonEnviar } from "@/componentes/menu/Botones";
import { Confirmar } from "@/componentes/menu/Confirmar";
import { Marco } from "@/componentes/menu/Marco";
import { modoLocal } from "@/servidor/bd";
import { listarPartidas, textoConfirmacion } from "@/servidor/partidas";
import { borrar, cargar } from "../acciones-menu";

export const dynamic = "force-dynamic";

const fecha = (iso: string) => new Date(iso).toLocaleString("es-ES", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });

export default async function Partidas({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  if (!modoLocal()) redirect("/prototipo");
  const [q, { partidas }] = await Promise.all([searchParams, listarPartidas()]);

  return (
    <Marco titulo="Cargar partida">
      <Aviso ok={q.ok} error={q.error} />
      {partidas.length === 0 ? (
        <p className="text-suave">
          No hay partidas guardadas. <Link href="/nuevo" className="font-semibold text-cesped underline">Funda un club</Link> para empezar.
        </p>
      ) : (
        <ul className="divide-y divide-borde rounded-2xl border border-borde bg-superficie">
          {partidas.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-4 p-4 sm:p-5">
              <Escudo principal={p.resumen?.colorPrincipal ?? "#6b6f66"} secundario={p.resumen?.colorSecundario ?? "#ffffff"} texto={p.resumen?.corto ?? "?"} tamano={48} />
              <div className="min-w-0 flex-1 basis-60">
                <h2 className="titulo truncate text-2xl leading-tight font-bold">{p.resumen?.club ?? "Partida recuperada"}</h2>
                <p className="text-sm">
                  {p.resumen
                    ? `${p.resumen.division}, grupo ${p.resumen.grupo}. Temporada ${p.resumen.temporada}, ${p.resumen.jornada} de ${p.resumen.jornadas} jornadas jugadas`
                    : "Ábrela para ver de qué club es."}
                </p>
                <p className="text-sm text-suave">{p.resumen ? `Mánager: ${p.resumen.manager}. ` : ""}Abierta el {fecha(p.jugada)}</p>
              </div>
              <form action={cargar}>
                <input type="hidden" name="id" value={p.id} />
                <BotonEnviar texto="Cargar" enviando="Abriendo…" className="rounded-full bg-cesped px-5 py-2 text-sm font-semibold text-white dark:text-black" />
              </form>
              <Confirmar
                accion={borrar}
                boton="Borrar"
                aviso="Se borran el club, su historial y todas sus temporadas. No se puede deshacer."
                texto={textoConfirmacion(p)}
                ocultos={{ id: p.id, origen: "partidas" }}
              />
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-sm text-suave">El juego guarda solo después de cada acción.</p>
    </Marco>
  );
}
