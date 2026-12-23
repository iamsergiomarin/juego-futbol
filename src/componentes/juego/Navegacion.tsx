"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Escudo } from "@/componentes/Escudo";

const SECCIONES = [
  { href: "/inicio", etiqueta: "Inicio", prefijos: ["/inicio"] },
  { href: "/club", etiqueta: "Club", prefijos: ["/club"] },
  { href: "/equipo", etiqueta: "Equipo", prefijos: ["/equipo", "/jugador"] },
  { href: "/competicion", etiqueta: "Competición", prefijos: ["/competicion", "/partido"] },
  { href: "/grada", etiqueta: "La Grada", prefijos: ["/grada"] },
];

export function Navegacion({
  club,
  temporada,
}: {
  club: { nombre: string; corto: string; colorPrincipal: string; colorSecundario: string; division: string; grupo: number };
  temporada: { numero: number; jugadas: number; total: number } | null;
}) {
  const ruta = usePathname();
  return (
    <header className="franjas sticky top-0 z-20 border-b-4 border-tiza/80 text-tiza">
      <div className="flex h-14 items-center gap-3 px-4 sm:px-6 lg:px-8">
        <Link href="/inicio" className="flex min-w-0 shrink-0 items-center gap-2.5">
          <Escudo principal={club.colorPrincipal} secundario={club.colorSecundario} texto={club.corto} tamano={30} />
          <span className="hidden min-w-0 leading-tight md:block">
            <span className="titulo block truncate text-xl font-bold">{club.nombre}</span>
            <span className="block text-xs text-tiza/70">
              {club.division} · Grupo {club.grupo}
            </span>
          </span>
        </Link>

        <nav aria-label="Secciones" className="-mx-1 flex min-w-0 flex-1 gap-1 overflow-x-auto px-1 md:justify-center">
          {SECCIONES.map((s) => {
            const activa = s.prefijos.some((p) => ruta === p || ruta.startsWith(`${p}/`));
            return (
              <Link
                key={s.href}
                href={s.href}
                aria-current={activa ? "page" : undefined}
                className={
                  "titulo shrink-0 rounded-md px-3.5 py-1 text-lg font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-tiza " +
                  (activa ? "bg-tiza text-noche" : "text-tiza/80 hover:bg-white/10 hover:text-tiza")
                }
              >
                {s.etiqueta}
              </Link>
            );
          })}
        </nav>

        {temporada ? (
          <div className="hidden shrink-0 text-right text-xs leading-tight text-tiza/70 lg:block">
            <span className="titulo block text-lg font-semibold text-tiza">Temporada {temporada.numero}</span>
            Jornada {Math.min(temporada.jugadas + 1, temporada.total)} de {temporada.total}
          </div>
        ) : null}
        <Link href="/" className="titulo shrink-0 rounded-md border border-tiza/40 px-3 py-1 text-lg font-semibold text-tiza/85 hover:bg-white/10 hover:text-tiza focus-visible:outline-2 focus-visible:outline-tiza">
          Menú
        </Link>
      </div>
    </header>
  );
}
