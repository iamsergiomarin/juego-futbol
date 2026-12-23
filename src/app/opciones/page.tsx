import { redirect } from "next/navigation";
import { Aviso } from "@/componentes/juego/Aviso";
import { BotonEnviar } from "@/componentes/menu/Botones";
import { Confirmar } from "@/componentes/menu/Confirmar";
import { Marco } from "@/componentes/menu/Marco";
import { modoLocal } from "@/servidor/bd";
import { leerOpciones } from "@/servidor/indicePartidas";
import { listarPartidas, textoConfirmacion } from "@/servidor/partidas";
import escritorio from "../../../desktop/package.json";
import { borrar, borrarTodosLosDatos, cambiarOpciones } from "../acciones-menu";

export const dynamic = "force-dynamic";

function Eleccion({ nombre, titulo, valor, opciones }: { nombre: string; titulo: string; valor: string; opciones: [string, string][] }) {
  return (
    <fieldset>
      <legend className="font-semibold">{titulo}</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {opciones.map(([v, texto]) => (
          <label key={v} className="cursor-pointer rounded-full border border-borde px-4 py-2 text-sm has-checked:border-cesped has-checked:bg-cesped-suave has-checked:font-semibold has-focus-visible:outline-2 has-focus-visible:outline-cesped">
            <input type="radio" name={nombre} value={v} defaultChecked={v === valor} className="sr-only" />
            {texto}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export default async function PaginaOpciones({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  if (!modoLocal()) redirect("/prototipo");
  const [q, { ultima, partidas }] = await Promise.all([searchParams, listarPartidas()]);
  const opciones = leerOpciones();

  return (
    <Marco titulo="Opciones">
      <Aviso ok={q.ok} error={q.error} />
      <form key={`${opciones.tema}-${opciones.velocidadDirecto}`} action={cambiarOpciones} className="space-y-6">
        <Eleccion nombre="tema" titulo="Aspecto" valor={opciones.tema} opciones={[["sistema", "Como Windows"], ["claro", "Claro"], ["oscuro", "Oscuro"]]} />
        <Eleccion nombre="velocidadDirecto" titulo="Velocidad del partido en directo" valor={opciones.velocidadDirecto} opciones={[["lenta", "Lenta"], ["normal", "Normal"], ["rapida", "Rápida"]]} />
        <BotonEnviar texto="Guardar opciones" enviando="Guardando…" className="rounded-full bg-cesped px-5 py-2.5 text-sm font-semibold text-white dark:text-black" />
      </form>

      {partidas.length > 0 ? (
        <section className="mt-10 space-y-6 border-t border-borde pt-8">
          {ultima ? (
            <div>
              <h2 className="titulo text-2xl font-bold">Borrar club</h2>
              <p className="mt-1 mb-3 text-sm text-suave">
                Elimina {ultima.resumen?.club ?? "la última partida"} con todas sus temporadas. {partidas.length > 1 ? "Las demás partidas se conservan." : ""}
              </p>
              <Confirmar
                key={ultima.id}
                accion={borrar}
                boton="Borrar club"
                aviso="Se borran el club, su historial y todas sus temporadas. No se puede deshacer."
                texto={textoConfirmacion(ultima)}
                ocultos={{ id: ultima.id, origen: "opciones" }}
              />
            </div>
          ) : null}
          <div>
            <h2 className="titulo text-2xl font-bold">Borrar todos los datos</h2>
            <p className="mt-1 mb-3 text-sm text-suave">Elimina todas las partidas de este ordenador ({partidas.length}) y restablece las opciones.</p>
            <Confirmar
              accion={borrarTodosLosDatos}
              boton="Borrar todo"
              aviso="Se borran todos tus clubes y las opciones. No se puede deshacer."
              texto="BORRAR TODO"
            />
          </div>
        </section>
      ) : null}
      <p className="mt-10 text-sm text-suave">Versión {escritorio.version}</p>
    </Marco>
  );
}
