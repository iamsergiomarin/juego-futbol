import Link from "next/link";
import { redirect } from "next/navigation";
import { Escudo } from "@/componentes/Escudo";
import { BotonEnviar, BotonSalir } from "@/componentes/menu/Botones";
import { modoLocal } from "@/servidor/bd";
import { listarPartidas } from "@/servidor/partidas";
import { cargar } from "./acciones-menu";

export const dynamic = "force-dynamic";

const ENTRADA =
  "titulo block w-full rounded-md px-4 py-2 text-left text-3xl font-semibold text-tiza/85 transition-colors hover:bg-white/10 hover:text-tiza focus-visible:outline-2 focus-visible:outline-tiza";

/** Menú principal del modo local. */
export default async function MenuPrincipal() {
  if (!modoLocal()) redirect("/prototipo");
  const { ultima, partidas } = await listarPartidas();
  const r = ultima?.resumen;

  return (
    <main className="franjas relative grid min-h-screen items-center overflow-hidden text-tiza">
      {/* Medio campo pintado de cal: el escudo del último club se coloca en el punto central. */}
      <svg aria-hidden viewBox="0 0 800 800" className="pointer-events-none absolute top-1/2 left-[calc(50%+18rem)] hidden h-[150vh] -translate-x-1/2 -translate-y-1/2 opacity-35 lg:block" fill="none" stroke="currentColor" strokeWidth="4">
        <path d="M400 -200V200M400 600V1000" />
        <circle cx="400" cy="400" r="200" />
      </svg>
      <div className="relative mx-auto grid w-full max-w-6xl items-center gap-10 px-6 py-12 lg:grid-cols-2">
        <div className="max-w-md">
          <h1 className="titulo px-4 text-6xl leading-none font-bold sm:text-7xl">Mánager de fútbol</h1>
          <nav aria-label="Menú principal" className="mt-10 space-y-1">
            {ultima ? (
              <form action={cargar}>
                <input type="hidden" name="id" value={ultima.id} />
                <BotonEnviar
                  texto="Continuar"
                  enviando="Abriendo…"
                  className="titulo mb-3 block w-full rounded-md bg-tiza px-4 py-2 text-left text-3xl font-bold text-noche transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tiza"
                />
                {r ? <p className="mb-3 px-4 text-tiza/75 lg:hidden">{r.club}, temporada {r.temporada}</p> : null}
              </form>
            ) : null}
            <Link href="/nuevo" className={ENTRADA}>Nueva partida</Link>
            {partidas.length > 0 ? <Link href="/partidas" className={ENTRADA}>Cargar partida</Link> : null}
            <Link href="/opciones" className={ENTRADA}>Opciones</Link>
            <BotonSalir className={ENTRADA} />
          </nav>
        </div>

        {r ? (
          <section aria-label="Última partida" className="hidden text-center lg:block">
            <div className="flex justify-center">
              <Escudo principal={r.colorPrincipal} secundario={r.colorSecundario} texto={r.corto} tamano={190} />
            </div>
            <div className="mt-5">
              <p className="titulo text-4xl font-bold">{r.club}</p>
              <p className="mt-1 text-tiza/75">
                {r.division}, grupo {r.grupo}. Temporada {r.temporada}, {r.jornada >= r.jornadas ? "liga terminada" : `jornada ${r.jornada + 1} de ${r.jornadas}`}
              </p>
            </div>
          </section>
        ) : null}
      </div>
    </main>
  );
}
