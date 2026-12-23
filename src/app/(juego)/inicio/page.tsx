import Link from "next/link";
import { objetivoDelClub } from "@/servidor/directiva";
import { situacion, textoConfianza, textoObjetivo } from "@/dominio/directiva";
import { Escudo } from "@/componentes/Escudo";
import { formatoDiaLargo, formatoEuros, formatoFechaHora, formatoSigno } from "@/componentes/formato";
import { Aviso } from "@/componentes/juego/Aviso";
import { BotonesJornada, PasarDia, VerEnDirecto } from "@/componentes/juego/BotonesJornada";
import { NOMBRE_DIA } from "@/dominio/entrenamiento";
import { Caja } from "@/componentes/juego/Caja";
import { TablaClasificacion } from "@/componentes/juego/Clasificacion";
import { rivalDelClub } from "@/servidor/rivalidad";
import { hayDirecto } from "@/servidor/directo";
import { Novedades } from "@/componentes/juego/Novedades";
import { BarraAnimo, Publicacion } from "@/componentes/juego/Publicacion";
import { PartidosDelClub } from "@/componentes/juego/Partidos";
import { bdLocal, modoLocal } from "@/servidor/bd";
import {
  pendientesDelClub,
  cabeceraClub,
  clasificacion,
  estadoTemporada,
  managerLocal,
  partidosClub,
  resumenEconomia,
} from "@/servidor/consultas";
import { estadoGrada, lineaDeTiempo } from "@/servidor/grada";
import { ultimasNoticias } from "@/servidor/noticias";
import { estadoSemana, jugadoresEstado, planteamientoClub } from "@/servidor/plantilla";
import { asegurarPlantilla } from "@/servidor/plantillaMinima";
import { resumenTemporada } from "@/servidor/temporada";
import { empezarTemporada } from "../acciones";

export const dynamic = "force-dynamic";

const NOMBRE_DESENLACE = {
  campeon: ["¡Campeones del grupo!", "Ascenso directo a la siguiente división."],
  ascenso: ["¡Ascenso por el playoff!", "Ganamos la final y el cruce. Subimos de categoría."],
  playoff: ["Se escapó en el playoff", "Nos quedamos a las puertas. La próxima temporada, otra vez."],
  permanencia: ["Temporada terminada", "Seguimos en la categoría. Toca preparar la siguiente."],
  descenso: ["Descenso", "Bajamos de categoría. Hay que reconstruir."],
} as const;

export default async function Inicio({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const q = await searchParams;
  const manager = (await managerLocal())!;
  // La página puede cargarse a la vez que el marco común: la reparación va antes de leer la plantilla.
  await asegurarPlantilla(manager.clubId);
  const club = (await cabeceraClub(manager.clubId))!;
  const bd = await bdLocal();
  const [temporada, tabla, jugados, pendientes, economia, noticias, resumen, jugadores, grada, ultimasGrada, porHacer] = await Promise.all([
    estadoTemporada(),
    clasificacion(club.grupoId),
    partidosClub(club.id, "jugados", 5),
    partidosClub(club.id, "pendientes", 6),
    resumenEconomia(club.id),
    ultimasNoticias(bd, club.id, 8),
    resumenTemporada(club.id),
    jugadoresEstado(bd, club.id),
    estadoGrada(bd, club.id),
    lineaDeTiempo(bd, club.id, "todo", 4),
    pendientesDelClub(club.id),
  ]);
  const planteamiento = await planteamientoClub(bd, club.id, jugadores);
  const directiva = await objetivoDelClub(bd, club.id);
  const semana = await estadoSemana(bd);
  const [proximo, ...siguientes] = pendientes;
  const rival = await rivalDelClub(bd, club.id);
  const enDirecto = await hayDirecto(bd, club.id);
  const esDerbi = !!proximo && proximo.competicion === "liga" && !!rival && (proximo.local.id === rival.id || proximo.visitante.id === rival.id);
  const mia = tabla.find((f) => f.id === club.id);
  const bajas = jugadores.filter((j) => j.jornadasLesion > 0).length;
  const cansados = jugadores.filter((j) => planteamiento.once.includes(j.id) && j.cansancio >= 0.35).length;

  return (
    <>
      <Aviso ok={q.ok} error={q.error} />
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Próximo partido o cierre de temporada */}
        <section className="franjas hero rounded-2xl p-5 text-tiza sm:p-6 lg:col-span-8">
          {proximo ? (
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="titulo text-2xl font-semibold">
                  Próximo partido · {proximo.competicion === "playoff" ? `Playoff de ascenso · ${proximo.ronda}` : `Jornada ${proximo.jornada} de ${temporada?.total}`}
                </p>
                <p className="text-sm text-suave first-letter:uppercase">{formatoFechaHora(proximo.inicio)}</p>
              </div>
              <div className="mt-5 grid grid-cols-[1fr_auto_1fr] items-center gap-4">
                {[proximo.local, null, proximo.visitante].map((eq, i) =>
                  eq ? (
                    <div key={eq.id} className="flex flex-col items-center gap-2 text-center">
                      <Escudo principal={eq.colorPrincipal} secundario={eq.colorSecundario} texto={eq.corto} tamano={64} titulo={eq.nombre} />
                      <span className={`titulo text-2xl leading-tight ${eq.id === club.id ? "font-bold" : "font-semibold"}`}>{eq.nombre}</span>
                      <span className="text-xs text-suave">{i === 0 ? "Local" : "Visitante"}</span>
                    </div>
                  ) : (
                    <span key="vs" className="flex flex-col items-center gap-1">
                      <span className="titulo text-4xl font-bold text-suave">vs</span>
                      {esDerbi ? <span className="rounded-full bg-albero px-3 py-0.5 text-xs font-bold text-noche">Derbi</span> : null}
                    </span>
                  ),
                )}
              </div>
              {mia && mia.jugados > 0 ? (
                <dl className="mt-6 grid grid-cols-2 gap-3 rounded-xl bg-fondo p-4 text-sm sm:grid-cols-4">
                  <div>
                    <dt className="text-xs text-suave">Posición</dt>
                    <dd className="text-lg font-bold">{mia.posicion}.º</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-suave">Puntos</dt>
                    <dd className="text-lg font-bold tabular-nums">{mia.puntos}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-suave">Balance</dt>
                    <dd className="text-lg font-bold tabular-nums">
                      {mia.ganados}-{mia.empatados}-{mia.perdidos}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-suave">Goles</dt>
                    <dd className="text-lg font-bold tabular-nums">
                      {mia.golesFavor} : {mia.golesContra}
                    </dd>
                  </div>
                </dl>
              ) : null}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-borde px-4 py-3 text-sm">
                <span>
                  <span className="font-semibold">{planteamiento.formacion}</span>
                  <span className="text-suave">
                    {" "}
                    · mentalidad {planteamiento.mentalidad} · presión {planteamiento.presion}
                    {planteamiento.condicionales.length > 0 ? ` · ${planteamiento.condicionales.length} condicional${planteamiento.condicionales.length > 1 ? "es" : ""}` : ""}
                  </span>
                  {bajas > 0 ? <span className="ml-2 font-semibold text-rival">✚ {bajas} de baja</span> : null}
                  {cansados > 0 ? <span className="ml-2 font-semibold text-amber-600">{cansados} titular{cansados > 1 ? "es" : ""} con poca energía</span> : null}
                </span>
                <Link href="/equipo/alineacion" className="font-semibold text-cesped hover:underline">
                  Cambiar alineación
                </Link>
              </div>
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-borde pt-4">
                {modoLocal() ? (
                  <p className="text-sm text-suave">
                    Hoy es {NOMBRE_DIA[semana.hoy].toLowerCase()}.{" "}
                    <Link href="/equipo/entrenamiento" className="font-semibold text-cesped hover:underline">
                      {semana.diasPendientes > 0 ? `Quedan ${semana.diasPendientes} ${semana.diasPendientes === 1 ? "sesión" : "sesiones"}` : "Entrenamiento"}
                    </Link>
                  </p>
                ) : (
                  <span />
                )}
                <div className="flex flex-wrap items-center gap-3">
                  {modoLocal() && semana.diasPendientes > 0 ? <PasarDia /> : null}
                  {modoLocal() ? <VerEnDirecto enCurso={enDirecto} /> : null}
                  <BotonesJornada local={modoLocal()} cuando={formatoFechaHora(proximo.inicio)} />
                </div>
              </div>
            </>
          ) : resumen?.fase === "terminada" && resumen.desenlace ? (
            <div className="flex h-full flex-col justify-center gap-2 py-4 text-center">
              <p className="titulo text-xl font-semibold">
                Temporada {resumen.numero} · {resumen.posicion}.º con {resumen.puntos} puntos
              </p>
              <p className="text-3xl font-bold">{NOMBRE_DESENLACE[resumen.desenlace][0]}</p>
              <p className="text-suave">{NOMBRE_DESENLACE[resumen.desenlace][1]}</p>
              {resumen.playoff.length > 0 ? (
                <ul className="mx-auto mt-3 space-y-1 text-sm">
                  {resumen.playoff.map((p) => (
                    <li key={p.id}>
                      <span className="text-suave">{p.ronda}:</span> {p.local} {p.golesLocal}-{p.golesVisitante} {p.visitante}
                      {p.golesLocal === p.golesVisitante ? <span className="text-suave"> (penaltis: {p.ganador})</span> : null}
                    </li>
                  ))}
                </ul>
              ) : null}
              <form action={empezarTemporada} className="mt-4">
                <button type="submit" className="rounded-full bg-cesped px-6 py-3 font-semibold text-white dark:text-black">
                  Empezar la temporada {resumen.numero + 1}
                </button>
              </form>
              <p className="mt-1 text-xs text-suave">
                Antes, revisa los contratos que terminan: quien no renueve se irá libre. La ventana de fichajes está abierta.
              </p>
            </div>
          ) : (
            <div className="flex h-full flex-col justify-center gap-3 py-6 text-center">
              <p className="titulo text-xl font-semibold">Playoff de ascenso</p>
              <p className="text-2xl font-bold">El playoff sigue sin nosotros</p>
              <ul className="mx-auto space-y-1 text-sm">
                {resumen?.playoff.map((p) => (
                  <li key={p.id}>
                    <span className="text-suave">{p.ronda}:</span> {p.local} {p.golesLocal ?? ""}
                    {p.golesLocal != null ? "-" : " vs "}
                    {p.golesVisitante ?? ""} {p.visitante}
                  </li>
                ))}
              </ul>
              <div className="mx-auto">
                <BotonesJornada local={modoLocal()} texto="Jugar la ronda" />
              </div>
            </div>
          )}
        </section>

        {/* Economía */}
        <Caja titulo="Economía" className="lg:col-span-4" enlace={{ href: "/club/economia", texto: "Detalle" }}>
          <p className="text-xs text-suave">En caja</p>
          <p className="text-3xl font-bold tabular-nums">{formatoEuros(economia.caja)}</p>
          {economia.ultimaJornada ? (
            <p className={`mt-1 text-sm font-semibold ${economia.ultimaJornada.neto >= 0 ? "text-cesped" : "text-rival"}`}>
              {formatoSigno(economia.ultimaJornada.neto)} en la jornada {economia.ultimaJornada.jornada}
            </p>
          ) : (
            <p className="mt-1 text-sm text-suave">Sin movimientos de jornada todavía: la taquilla llega con el primer partido en casa y los salarios se pagan cada sábado.</p>
          )}
          <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-borde pt-4 text-sm">
            <div>
              <dt className="text-xs text-suave">Ingresos</dt>
              <dd className="font-semibold text-cesped tabular-nums">{formatoEuros(economia.ingresos)}</dd>
            </div>
            <div>
              <dt className="text-xs text-suave">Gastos</dt>
              <dd className="font-semibold text-rival tabular-nums">{formatoEuros(Math.abs(economia.gastos))}</dd>
            </div>
            <div className="col-span-2">
              <dt className="text-xs text-suave">Masa salarial (por temporada)</dt>
              <dd className="font-semibold tabular-nums">{formatoEuros(economia.masaSalarial)}</dd>
            </div>
          </dl>
          {economia.porConcepto.length > 0 ? (
            <ul className="mt-4 space-y-1.5 border-t border-borde pt-4 text-sm">
              {economia.porConcepto.slice(0, 5).map((c) => (
                <li key={c.concepto} className="flex justify-between gap-3">
                  <span className="truncate text-suave">{c.concepto}</span>
                  <span className={`tabular-nums ${c.importe >= 0 ? "" : "text-rival"}`}>{formatoSigno(c.importe)}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </Caja>

        {/* Clasificación */}
        <Caja
          titulo={`Clasificación · ${club.division}, grupo ${club.grupo}`}
          enlace={{ href: "/competicion", texto: "Completa" }}
          className="lg:col-span-7 lg:row-span-2"
          sinRelleno
        >
          <TablaClasificacion filas={tabla} propio={club.id} compacta conDescenso={club.division !== "Quinta"} />
        </Caja>

        {porHacer.length > 0 ? (
          <Caja titulo="Pendiente en el club" className="lg:col-span-12">
            <ul className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
              {porHacer.map((p) => (
                <li key={p.enlace}>
                  <Link href={p.enlace} className="block rounded-xl border border-borde px-4 py-3 hover:border-cesped">
                    {p.texto}
                  </Link>
                </li>
              ))}
            </ul>
          </Caja>
        ) : null}

        {/* Directiva */}
        <Caja titulo="La directiva" className="lg:col-span-5 self-start">
          <p className="titulo text-2xl font-semibold">{textoObjetivo(directiva.objetivo)}</p>
          {mia ? (
            <p className={`mt-1 text-sm font-semibold ${situacion(mia.posicion, directiva.objetivo) === "fuera" ? "text-rival" : "text-cesped"}`}>
              {mia.posicion}.º ahora:{" "}
              {{ dentro: "dentro del objetivo", al_limite: "justo en el límite", fuera: "fuera del objetivo" }[situacion(mia.posicion, directiva.objetivo)]}
            </p>
          ) : null}
          <p className="mt-4 text-xs text-suave">{textoConfianza(directiva.confianza)}</p>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-fondo" role="img" aria-label={`Confianza de la directiva: ${directiva.confianza} de 100`}>
            <div className={`h-full rounded-full ${directiva.confianza < 30 ? "bg-rival" : directiva.confianza < 60 ? "bg-suave" : "bg-cesped"}`} style={{ width: `${directiva.confianza}%` }} />
          </div>
          <p className="mt-3 text-xs text-suave">Al acabar la temporada, cumplir el objetivo trae un premio y más confianza; fallarlo, lo contrario.</p>
        </Caja>

        {/* Novedades */}
        <Caja titulo="Novedades del cuerpo técnico" className="lg:col-span-5">
          <Novedades noticias={noticias} />
        </Caja>

        {/* Últimos y próximos */}
        <div className="grid gap-5 lg:col-span-5">
          <Caja titulo="Últimos partidos" enlace={{ href: "/competicion/calendario", texto: "Calendario" }}>
            <PartidosDelClub partidos={jugados} clubId={club.id} vacio="Todavía no se ha jugado ninguna jornada." />
          </Caja>
          <Caja titulo="Próximos partidos">
            <PartidosDelClub partidos={siguientes} clubId={club.id} vacio="No quedan partidos esta temporada." />
            {temporada?.proximaFecha && proximo ? (
              <p className="mt-3 text-xs text-suave first-letter:uppercase">Siguiente cita: {formatoDiaLargo(temporada.proximaFecha)}</p>
            ) : null}
          </Caja>
        </div>

        {/* La Grada */}
        <Caja titulo="La Grada" className="lg:col-span-12" enlace={{ href: "/grada", texto: "Ver todo" }} sinRelleno>
          <div className="grid gap-x-6 lg:grid-cols-12">
            <div className="px-5 pb-5 lg:col-span-3">
              <p className="text-xs text-suave">Ambiente</p>
              <div className="mt-1">
                <BarraAnimo animo={grada.animo} etiqueta={grada.etiqueta} tono={grada.tono} />
              </div>
            </div>
            <div className="grid divide-y divide-borde border-t border-borde lg:col-span-9 lg:grid-cols-2 lg:divide-x lg:divide-y-0 lg:border-t-0 lg:border-l">
              {ultimasGrada.slice(0, 2).map((p) => (
                <Publicacion key={p.id} p={p} sinRespuestas />
              ))}
              {ultimasGrada.length === 0 ? <p className="p-5 text-sm text-suave">La grada aún no ha dicho nada.</p> : null}
            </div>
          </div>
        </Caja>
      </div>
    </>
  );
}
