import Link from "next/link";
import { redirect } from "next/navigation";
import { Aviso } from "@/componentes/juego/Aviso";
import { Caja } from "@/componentes/juego/Caja";
import { ControlDirecto } from "@/componentes/juego/ControlDirecto";
import { FormularioCambio } from "@/componentes/juego/FormularioCambio";
import { BotonesJornada } from "@/componentes/juego/BotonesJornada";
import { bdLocal } from "@/servidor/bd";
import { leerOpciones } from "@/servidor/indicePartidas";
import { managerLocal } from "@/servidor/consultas";
import { vistaDirecto } from "@/servidor/directo";
import { modoLocal } from "@/servidor/bd";
import { ordenPartidoDirecto } from "../../acciones";

export const dynamic = "force-dynamic";

/** Milisegundos por minuto de juego según la velocidad elegida en Opciones. */
const PAUSA = { lenta: 1600, normal: 900, rapida: 350 } as const;

const ICONO: Record<string, string> = { gol: "⚽", ocasion: "·", cambio: "⇄", tactica: "✎", condicional: "✎", descanso: "◐", final: "■" };
const POSICION: Record<string, string> = { POR: "POR", DEF: "DEF", MED: "MED", DEL: "DEL" };

function Cansancio({ valor }: { valor: number }) {
  const color = valor > 0.6 ? "bg-rival" : valor > 0.35 ? "bg-suave" : "bg-cesped";
  return (
    <span className="inline-block h-1.5 w-14 overflow-hidden rounded-full bg-fondo align-middle" title={`Cansancio ${Math.round(valor * 100)} %`}>
      <span className={`block h-full ${color}`} style={{ width: `${Math.round(valor * 100)}%` }} />
    </span>
  );
}

export default async function Directo({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const q = await searchParams;
  const manager = (await managerLocal())!;
  const v = await vistaDirecto(await bdLocal(), manager.clubId);
  if (!v) redirect("/inicio");

  const mio = v.lado === "local" ? 0 : 1;
  const cronica = [...v.eventos].reverse();
  const quedan = v.maximoCambios - v.cambios - v.cambiosPendientes;

  return (
    <>
      <Aviso ok={q.ok} error={q.error} />
      <section className="franjas hero overflow-hidden rounded-2xl p-5 text-tiza sm:p-7">
        <div className="flex items-center justify-between gap-3 text-sm">
          <Link href="/inicio" className="hover:underline">
            ← Inicio
          </Link>
          <span className="rounded-full bg-black/30 px-3 py-0.5 font-semibold tabular-nums">{v.terminado ? "Final" : `Minuto ${v.minuto}'`}</span>
        </div>
        <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-center sm:gap-6">
          <p className="titulo text-xl font-semibold sm:text-3xl">{v.local}</p>
          <p className="titulo text-5xl font-bold tabular-nums sm:text-7xl" aria-label={`Marcador ${v.goles[0]} a ${v.goles[1]}`}>
            {v.goles[0]} – {v.goles[1]}
          </p>
          <p className="titulo text-xl font-semibold sm:text-3xl">{v.visitante}</p>
        </div>
        <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-black/30" role="progressbar" aria-valuenow={v.minuto} aria-valuemin={0} aria-valuemax={90}>
          <div className="h-full rounded-full bg-albero" style={{ width: `${(v.minuto / 90) * 100}%` }} />
        </div>
      </section>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <ControlDirecto minuto={v.minuto} terminado={v.terminado} pausa={PAUSA[leerOpciones().velocidadDirecto]} />
        {v.terminado && modoLocal() ? <BotonesJornada local texto="Cerrar la jornada" /> : null}
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-12">
        <Caja titulo="Crónica" className="lg:col-span-7" sinRelleno>
          {cronica.length === 0 ? (
            <p className="px-5 pb-5 text-sm text-suave">El árbitro está a punto de pitar. Pulsa «Seguir el partido».</p>
          ) : (
            <ol className="divide-y divide-borde">
              {cronica.map((e, i) => (
                <li key={i} className={`flex gap-3 px-5 py-2 text-sm ${e.tipo === "gol" ? "bg-albero/10 font-semibold" : ""}`}>
                  <span className="w-9 shrink-0 text-right tabular-nums text-suave">{e.minuto}&apos;</span>
                  <span className="w-4 shrink-0 text-center" aria-hidden>
                    {ICONO[e.tipo] ?? "·"}
                  </span>
                  <span>{e.texto}</span>
                </li>
              ))}
            </ol>
          )}
          <dl className="grid grid-cols-3 gap-2 border-t border-borde px-5 py-3 text-center text-sm">
            <div>
              <dt className="text-xs text-suave">Tiros</dt>
              <dd className="tabular-nums">{v.tiros[0]} – {v.tiros[1]}</dd>
            </div>
            <div>
              <dt className="text-xs text-suave">Posesión</dt>
              <dd className="tabular-nums">{v.posesion[0]} % – {v.posesion[1]} %</dd>
            </div>
            <div>
              <dt className="text-xs text-suave">Ocasiones (xG)</dt>
              <dd className="tabular-nums">{String(v.xg[0]).replace(".", ",")} – {String(v.xg[1]).replace(".", ",")}</dd>
            </div>
          </dl>
        </Caja>

        <div className="grid content-start gap-5 lg:col-span-5">
          {!v.terminado ? (
            <Caja titulo="Planteamiento">
              <form action={ordenPartidoDirecto} className="grid gap-3 text-sm">
                <input type="hidden" name="tipo" value="tactica" />
                <label className="grid gap-1">
                  <span className="text-xs text-suave">Mentalidad</span>
                  <select name="mentalidad" defaultValue={v.mentalidad} className="rounded-lg border border-borde bg-fondo px-2 py-1.5">
                    <option value="defensiva">Defensiva</option>
                    <option value="equilibrada">Equilibrada</option>
                    <option value="ofensiva">Ofensiva</option>
                  </select>
                </label>
                <label className="grid gap-1">
                  <span className="text-xs text-suave">Presión</span>
                  <select name="presion" defaultValue={v.presion} className="rounded-lg border border-borde bg-fondo px-2 py-1.5">
                    <option value="baja">Baja</option>
                    <option value="normal">Normal</option>
                    <option value="alta">Alta (más cansancio)</option>
                  </select>
                </label>
                <button type="submit" className="justify-self-start rounded-full border border-cesped px-4 py-1.5 font-semibold text-cesped hover:bg-cesped-suave">
                  Dar la orden
                </button>
              </form>
              {v.pendientes > 0 ? <p className="mt-3 text-xs text-suave">Hay {v.pendientes === 1 ? "una orden pendiente" : `${v.pendientes} órdenes pendientes`}: se aplican en la próxima interrupción del juego.</p> : null}
            </Caja>
          ) : null}

          <Caja titulo={`Tu equipo · cambios ${v.cambios}/${v.maximoCambios}`} sinRelleno>
            <ul className="divide-y divide-borde text-sm">
              {v.titulares.map((j) => (
                <li key={j.id} className="flex items-center justify-between gap-3 px-5 py-1.5">
                  <span>
                    <span className="mr-2 text-xs text-suave">{POSICION[j.posicion]}</span>
                    {j.nombre}
                  </span>
                  <Cansancio valor={j.cansancio} />
                </li>
              ))}
            </ul>
            {!v.terminado ? <FormularioCambio titulares={v.titulares} banquillo={v.banquillo} quedan={quedan} /> : null}
          </Caja>
        </div>
      </div>
      <p className="mt-4 text-xs text-suave">
        Marcador {v.goles[mio]}–{v.goles[1 - mio]} para ti. Si sales del partido y juegas la jornada desde el Inicio, el resto del partido se juega con las órdenes que hayas dado.
      </p>
    </>
  );
}
