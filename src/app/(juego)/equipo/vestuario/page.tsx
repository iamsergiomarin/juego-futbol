import Link from "next/link";
import { COLOR_POSICION, formatoMedia, NOMBRE_PERSONALIDAD } from "@/componentes/formato";
import { Aviso } from "@/componentes/juego/Aviso";
import { Caja } from "@/componentes/juego/Caja";
import { Pestanas } from "@/componentes/juego/Pestanas";
import { bdLocal } from "@/servidor/bd";
import { managerLocal } from "@/servidor/consultas";
import { datosVestuario } from "@/servidor/vestuario";
import { decidirVestuario } from "../../acciones";
import { PESTANAS_EQUIPO } from "../pestanas";

export const dynamic = "force-dynamic";

function Barra({ valor }: { valor: number }) {
  const color = valor < 30 ? "bg-rival" : valor < 55 ? "bg-suave" : "bg-cesped";
  return (
    <div className="h-2 overflow-hidden rounded-full bg-fondo" role="img" aria-label={`${valor} de 100`}>
      <div className={`h-full rounded-full ${color}`} style={{ width: `${valor}%` }} />
    </div>
  );
}

export default async function Vestuario({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const q = await searchParams;
  const manager = (await managerLocal())!;
  const d = await datosVestuario(await bdLocal(), manager.clubId);
  const descontentos = d.plantilla.filter((j) => j.moral <= 38).length;

  return (
    <>
      <Pestanas titulo="Equipo" pestanas={PESTANAS_EQUIPO} />
      <Aviso ok={q.ok} error={q.error} />

      <div className="grid gap-5 lg:grid-cols-12">
        <Caja titulo="Ambiente del vestuario" className="lg:col-span-4 self-start">
          <p className="titulo text-3xl font-semibold">{d.textoAmbiente}</p>
          <div className="mt-3">
            <Barra valor={d.ambiente} />
          </div>
          <p className="mt-3 text-sm text-suave">
            Sale de la moral de tus catorce mejores jugadores. Los líderes lo sostienen; dos conflictivos con la moral baja lo hunden. La moral cambia con los resultados, los minutos y tus decisiones, y afecta al
            rendimiento en el campo.
          </p>
          {descontentos > 0 ? (
            <p className="mt-3 text-sm font-semibold text-rival">
              {descontentos} {descontentos === 1 ? "jugador está descontento" : "jugadores están descontentos"}.
            </p>
          ) : null}
        </Caja>

        <div className="grid gap-5 lg:col-span-8">
          <Caja titulo={d.pendientes.length > 0 ? `Decisiones pendientes (${d.pendientes.length})` : "Decisiones pendientes"}>
            {d.pendientes.length === 0 ? (
              <p className="text-sm text-suave">Nada que resolver. Cuando algo se mueva en el vestuario (una queja, una petición, una bronca) te lo plantearán aquí.</p>
            ) : (
              <div className="grid gap-4">
                {d.pendientes.map((p) => (
                  <article key={p.id} className="rounded-xl border border-borde p-4">
                    <h3 className="titulo text-lg font-semibold">{p.titulo}</h3>
                    <p className="mt-1 text-sm">{p.texto}</p>
                    <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                      {p.opciones.map((o) => (
                        <li key={o.id}>
                          <form action={decidirVestuario} className="h-full">
                            <input type="hidden" name="id" value={p.id} />
                            <input type="hidden" name="opcion" value={o.id} />
                            <button type="submit" className="h-full w-full rounded-xl border border-borde px-4 py-3 text-left hover:border-cesped">
                              <span className="block text-sm font-semibold">{o.texto}</span>
                              <span className="mt-0.5 block text-xs text-suave">{o.detalle}</span>
                            </button>
                          </form>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-3 text-xs text-suave">Si no decides antes del próximo partido, se tomará como una falta de respuesta y tendrá su coste.</p>
                  </article>
                ))}
              </div>
            )}
          </Caja>

          {d.historial.length > 0 ? (
            <Caja titulo="Lo que has decidido">
              <ul className="space-y-3 text-sm">
                {d.historial.map((h) => (
                  <li key={h.id}>
                    <span className="font-semibold">{h.titulo}</span>
                    {h.jornada ? <span className="ml-1.5 text-xs text-suave">J{h.jornada}</span> : null}
                    <span className="block text-suave">{h.resultado}</span>
                  </li>
                ))}
              </ul>
            </Caja>
          ) : null}
        </div>

        <Caja titulo="Moral de la plantilla" className="lg:col-span-12" sinRelleno>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-suave">
                <th className="px-5 py-2 font-normal">Jugador</th>
                <th className="px-2 py-2 font-normal">Carácter</th>
                <th className="px-2 py-2 text-right font-normal">Media</th>
                <th className="w-1/3 px-5 py-2 font-normal">Moral</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-borde">
              {d.plantilla.map((j) => (
                <tr key={j.id}>
                  <td className="px-5 py-2">
                    <Link href={`/jugador/${j.id}`} className="font-semibold hover:underline">
                      {j.nombre} {j.apellido}
                    </Link>{" "}
                    <span className={`ml-1 rounded px-1.5 py-0.5 text-xs ${COLOR_POSICION[j.posicion as "POR"]}`}>{j.posicion}</span>
                  </td>
                  <td className="px-2 py-2 text-suave">{NOMBRE_PERSONALIDAD[j.personalidad] ?? j.personalidad}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{formatoMedia(j.media)}</td>
                  <td className="px-5 py-2">
                    <div className="flex items-center gap-3">
                      <div className="flex-1">
                        <Barra valor={j.moral} />
                      </div>
                      <span className="w-8 text-right tabular-nums text-suave">{j.moral}</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Caja>
      </div>
    </>
  );
}
