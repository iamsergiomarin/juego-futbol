import type { Rng } from "@/motor";
import { RIVALIDAD, VESTUARIO } from "./reglas";

export type TipoDecision = "prensa_previa" | "derbi_previa" | "suplente_descontento" | "peticion_subida" | "roce" | "cena_equipo" | "charla_lider";

export interface JugadorVestuario {
  id: string;
  nombre: string;
  apellido: string;
  personalidad: string;
  moral: number;
  media: number;
  salario: number;
  lesionado: boolean;
}

export interface Opcion {
  id: string;
  texto: string;
  detalle: string;
}

/** Una decisión que el vestuario le plantea al mánager. Se guarda como dato en la base. */
export interface Decision {
  tipo: TipoDecision;
  jugadorId: string | null;
  otroId: string | null;
  titulo: string;
  texto: string;
  opciones: Opcion[];
}

export interface Efectos {
  moral: { jugadorId: string; delta: number }[];
  /** Variación de moral de toda la plantilla del primer equipo. */
  moralPlantilla: number;
  /** Euros del juego (negativo = gasto). */
  dinero: number;
  conceptoDinero?: string;
  subidaSalario?: { jugadorId: string; porcentaje: number };
  /** Cambios en la popularidad del club (0-100) y en la confianza de la directiva (0-100). */
  popularidad?: number;
  confianza?: number;
  /** Frase que se guarda como resultado de la decisión. */
  resultado: string;
}

export const IGNORAR = "ignorar";

export function limitarMoral(valor: number): number {
  return Math.max(VESTUARIO.moralMinima, Math.min(VESTUARIO.moralMaxima, Math.round(valor)));
}

/** Ambiente 0-100: moral de los mejores jugadores, con el peso de líderes y conflictivos. */
export function ambienteVestuario(jugadores: JugadorVestuario[]): number {
  const clave = [...jugadores].sort((a, b) => b.media - a.media).slice(0, VESTUARIO.jugadoresParaAmbiente);
  if (clave.length === 0) return 50;
  let ambiente = clave.reduce((s, j) => s + j.moral, 0) / clave.length;
  if (clave.some((j) => j.personalidad === "lider" && j.moral >= 55)) ambiente += 3;
  if (clave.filter((j) => j.personalidad === "conflictivo" && j.moral < 50).length >= 2) ambiente -= 4;
  return Math.max(0, Math.min(100, Math.round(ambiente)));
}

export function textoAmbiente(ambiente: number): string {
  if (ambiente >= 75) return "Una piña";
  if (ambiente >= 60) return "Buen ambiente";
  if (ambiente >= 45) return "Tranquilo";
  if (ambiente >= 30) return "Tenso";
  return "Vestuario roto";
}

const nombreCompleto = (j: JugadorVestuario) => `${j.nombre} ${j.apellido}`;
const euros = (n: number) => `${n.toLocaleString("es-ES")} €`;

export interface ContextoSorteo {
  /** Últimos resultados del club, del más reciente al más antiguo ("G", "E", "P"). */
  racha: string[];
  /** Tipos con una decisión ya pendiente: no se repiten. */
  pendientes: TipoDecision[];
  /** Jugadores ya implicados en una decisión pendiente. */
  implicados: string[];
  /** Próximo rival de liga, si lo hay, y si es el derbi. */
  proximo?: { nombre: string; derbi: boolean };
}

/** Elige, si procede, la decisión del momento. Determinista con el generador que se le pase. */
export function sortearDecision(rng: Rng, jugadores: JugadorVestuario[], ctx: ContextoSorteo): Decision | null {
  const libres = jugadores.filter((j) => !ctx.implicados.includes(j.id));
  const candidatas: { peso: number; crear: () => Decision }[] = [];
  const elegir = <T,>(lista: T[]): T => lista[Math.floor(rng() * lista.length)];
  const sin = (t: TipoDecision) => !ctx.pendientes.includes(t);

  if (ctx.proximo?.derbi && sin("derbi_previa")) return derbiPrevia(ctx.proximo.nombre);
  if (ctx.proximo && sin("prensa_previa") && rng() < RIVALIDAD.probabilidadPrevia) return prensaPrevia(ctx.proximo.nombre);

  if (sin("suplente_descontento")) {
    const quejosos = libres.filter((j) => j.moral <= VESTUARIO.moralQueja && !j.lesionado);
    if (quejosos.length > 0) candidatas.push({ peso: 4, crear: () => suplenteDescontento(elegir(quejosos)) });
  }
  if (sin("peticion_subida")) {
    const mejores = [...libres].sort((a, b) => b.media - a.media).slice(0, 6).filter((j) => j.moral >= 55 && j.personalidad !== "timido");
    if (mejores.length > 0) candidatas.push({ peso: 2, crear: () => peticionSubida(elegir(mejores)) });
  }
  if (sin("roce")) {
    const conflictivos = libres.filter((j) => j.personalidad === "conflictivo");
    const otros = libres.filter((j) => j.personalidad !== "conflictivo");
    if (conflictivos.length > 0 && otros.length > 0) candidatas.push({ peso: 3, crear: () => roce(elegir(conflictivos), elegir(otros)) });
  }
  if (sin("cena_equipo")) {
    const mala = ctx.racha.length >= 3 && ctx.racha.slice(0, 3).every((r) => r !== "G");
    if (mala) candidatas.push({ peso: 5, crear: cenaEquipo });
  }
  if (sin("charla_lider")) {
    const lideres = libres.filter((j) => j.personalidad === "lider" && j.moral >= 45 && !j.lesionado);
    if (lideres.length > 0) candidatas.push({ peso: 2, crear: () => charlaLider(elegir(lideres)) });
  }
  if (candidatas.length === 0) return null;
  const total = candidatas.reduce((s, c) => s + c.peso, 0);
  let tirada = rng() * total;
  for (const c of candidatas) {
    tirada -= c.peso;
    if (tirada < 0) return c.crear();
  }
  return candidatas[candidatas.length - 1].crear();
}

function prensaPrevia(rival: string): Decision {
  return {
    tipo: "prensa_previa",
    jugadorId: null,
    otroId: null,
    titulo: `La prensa te espera antes del ${rival}`,
    texto: `Los micrófonos están abiertos en la sala de prensa. Te preguntan por el próximo rival, ${rival}, y por el momento del equipo. Lo que digas mañana será titular.`,
    opciones: [
      { id: "ambicioso", texto: "«Vamos a por los tres puntos»", detalle: "Contagia ambición: sube la moral y algo la popularidad." },
      { id: "prudente", texto: "«Respeto al rival, trabajo y humildad»", detalle: "Imagen seria: poca moral, pero la directiva lo agradece." },
      { id: "pinchar", texto: `Pinchar al ${rival}`, detalle: "El vestuario se crece y la grada lo celebra, pero a la directiva no le gusta el ruido." },
    ],
  };
}

function derbiPrevia(rival: string): Decision {
  return {
    tipo: "derbi_previa",
    jugadorId: null,
    otroId: null,
    titulo: `Se acerca el derbi con el ${rival}`,
    texto: `La ciudad no habla de otra cosa. Las peñas preparan el recibimiento y los jugadores llevan días con el partido en la cabeza. Hay que elegir qué clima quieres para el derbi.`,
    opciones: [
      { id: "encender", texto: "Encender a la afición", detalle: "Popularidad y moral por las nubes, pero la directiva teme que se desmadre." },
      { id: "calma", texto: "Pedir calma y cabeza fría", detalle: "Menos fuego, más control: la directiva lo aprueba." },
    ],
  };
}

function suplenteDescontento(j: JugadorVestuario): Decision {
  return {
    tipo: "suplente_descontento",
    jugadorId: j.id,
    otroId: null,
    titulo: `${j.apellido} pide explicaciones`,
    texto: `${nombreCompleto(j)} lleva semanas sin sitio y se ha plantado en tu despacho: «Necesito saber qué piensas de mí. Así no puedo seguir». Si no le das respuesta antes del partido, lo tomará como un portazo.`,
    opciones: [
      { id: "hablar", texto: "Hablar con él con franqueza", detalle: "Sube su moral. Surte menos efecto en los conflictivos y más en los tímidos." },
      { id: "minutos", texto: "Prometerle minutos", detalle: "Dispara su moral, pero los tres mejores del equipo lo notan y se resienten un poco." },
    ],
  };
}

function peticionSubida(j: JugadorVestuario): Decision {
  const extra = Math.round((j.salario * VESTUARIO.subidaSalarioPorcentaje) / 100 / 500) * 500;
  return {
    tipo: "peticion_subida",
    jugadorId: j.id,
    otroId: null,
    titulo: `${j.apellido} quiere cobrar más`,
    texto: `${nombreCompleto(j)} está en su mejor momento y lo sabe: «Rindo, juego y el club lo nota en la taquilla. Quiero que mi contrato lo refleje». Su representante ya ha llamado dos veces.`,
    opciones: [
      { id: "subir", texto: `Subirle el sueldo un ${VESTUARIO.subidaSalarioPorcentaje} %`, detalle: `Moral por las nubes. Cuesta ${euros(extra)} más por temporada.` },
      { id: "negar", texto: "Decirle que no", detalle: "Se queda sin la subida y su moral cae con fuerza." },
      { id: "prometer", texto: "Prometerle hablar en verano", detalle: "Gana tiempo: su moral sube un poco, sin gastar nada." },
    ],
  };
}

function roce(conflictivo: JugadorVestuario, otro: JugadorVestuario): Decision {
  return {
    tipo: "roce",
    jugadorId: conflictivo.id,
    otroId: otro.id,
    titulo: `Bronca entre ${conflictivo.apellido} y ${otro.apellido}`,
    texto: `Después del entrenamiento, ${nombreCompleto(conflictivo)} y ${nombreCompleto(otro)} han acabado a gritos en el pasillo del vestuario. Los compañeros se han puesto en medio. Todos esperan tu reacción.`,
    opciones: [
      { id: "mediar", texto: "Sentarlos y mediar", detalle: "Los dos bajan la guardia: moral al alza para ambos." },
      { id: "multar", texto: `Multar al conflictivo (${euros(VESTUARIO.multa)})`, detalle: `${conflictivo.apellido} se enfada, pero la plantilla respeta la mano firme. La multa entra en caja.` },
    ],
  };
}

function cenaEquipo(): Decision {
  return {
    tipo: "cena_equipo",
    jugadorId: null,
    otroId: null,
    titulo: "Tres jornadas sin ganar: el grupo lo nota",
    texto: "El vestuario está callado y los entrenamientos se hacen cuesta arriba. El capitán te sugiere salir a cenar juntos para quitar presión: «Hay que volver a reírse, mister».",
    opciones: [
      { id: "cena", texto: `Organizar una cena de equipo (${euros(VESTUARIO.costeCena)})`, detalle: "Sube la moral de toda la plantilla." },
      { id: "libre", texto: "Dar la tarde libre", detalle: "No cuesta nada y alivia un poco al grupo." },
    ],
  };
}

function charlaLider(j: JugadorVestuario): Decision {
  return {
    tipo: "charla_lider",
    jugadorId: j.id,
    otroId: null,
    titulo: `${j.apellido} pide la palabra`,
    texto: `${nombreCompleto(j)} es el que manda en el vestuario y quiere hablar al grupo antes del próximo partido: «Si me dejas, les digo lo que hay que decir».`,
    opciones: [
      { id: "dejar", texto: "Dejar que hable él", detalle: "Refuerza su liderazgo y levanta al grupo." },
      { id: "yo", texto: "Hablar tú al grupo", detalle: "Mantienes el control, con menos efecto en el vestuario." },
    ],
  };
}

/** Consecuencias de elegir una opción (IGNORAR es lo que pasa si no se decide a tiempo). */
export function resolverDecision(tipo: TipoDecision, opcion: string, p: JugadorVestuario | null, otro: JugadorVestuario | null, mejores: string[]): Efectos {
  const vacio: Efectos = { moral: [], moralPlantilla: 0, dinero: 0, resultado: "" };
  const apellido = p?.apellido ?? "";
  switch (tipo) {
    case "prensa_previa": {
      if (opcion === "ambicioso") return { ...vacio, moralPlantilla: 3, popularidad: 1, resultado: "Tus palabras animaron al vestuario (moral +3 a toda la plantilla, popularidad +1)." };
      if (opcion === "prudente") return { ...vacio, moralPlantilla: 1, confianza: 1, resultado: "Una rueda de prensa sobria: la directiva toma nota (confianza +1, moral +1)." };
      if (opcion === "pinchar") return { ...vacio, moralPlantilla: 4, popularidad: 2, confianza: -2, resultado: "Titular incendiario: el vestuario se crece y la grada aplaude (moral +4, popularidad +2), pero la directiva frunce el ceño (confianza −2)." };
      return { ...vacio, popularidad: -1, resultado: "Dejaste plantada a la prensa y los medios no lo olvidan (popularidad −1)." };
    }
    case "derbi_previa": {
      if (opcion === "encender") return { ...vacio, moralPlantilla: 4, popularidad: 3, confianza: -1, resultado: "La ciudad entera vibra con el derbi (moral +4, popularidad +3, confianza −1)." };
      if (opcion === "calma") return { ...vacio, moralPlantilla: 2, confianza: 1, resultado: "Mensaje de cabeza fría: el grupo llega centrado y la directiva respira (moral +2, confianza +1)." };
      return { ...vacio, moralPlantilla: -1, resultado: "Sin mensaje del mánager, el vestuario llega al derbi algo despistado (moral −1)." };
    }
    case "suplente_descontento": {
      if (!p) return vacio;
      if (opcion === "hablar") {
        const delta = p.personalidad === "conflictivo" ? 4 : p.personalidad === "timido" ? 12 : 10;
        return { ...vacio, moral: [{ jugadorId: p.id, delta }], resultado: `${apellido} salió del despacho más tranquilo (moral +${delta}).` };
      }
      if (opcion === "minutos") {
        return {
          ...vacio,
          moral: [{ jugadorId: p.id, delta: 16 }, ...mejores.slice(0, 3).map((id) => ({ jugadorId: id, delta: -2 }))],
          resultado: `Le prometiste minutos a ${apellido} (moral +16). Los tres mejores del equipo lo han notado (moral −2).`,
        };
      }
      const extra = p.personalidad === "conflictivo" ? -2 : 0;
      return { ...vacio, moral: [{ jugadorId: p.id, delta: -8 }], moralPlantilla: extra, resultado: `Dejaste sin respuesta a ${apellido}: se lo tomó como un desplante (moral −8).` };
    }
    case "peticion_subida": {
      if (!p) return vacio;
      if (opcion === "subir") {
        return { ...vacio, moral: [{ jugadorId: p.id, delta: 20 }], subidaSalario: { jugadorId: p.id, porcentaje: VESTUARIO.subidaSalarioPorcentaje }, resultado: `Subida de sueldo para ${apellido} (moral +20).` };
      }
      if (opcion === "prometer") return { ...vacio, moral: [{ jugadorId: p.id, delta: 5 }], resultado: `${apellido} acepta esperar hasta el verano (moral +5).` };
      const delta = p.personalidad === "ambicioso" ? -18 : -12;
      return { ...vacio, moral: [{ jugadorId: p.id, delta }], resultado: `Le negaste la subida a ${apellido}: no lo ha encajado bien (moral ${delta}).` };
    }
    case "roce": {
      if (!p || !otro) return vacio;
      if (opcion === "mediar") {
        return { ...vacio, moral: [{ jugadorId: p.id, delta: 3 }, { jugadorId: otro.id, delta: 3 }], resultado: `${p.apellido} y ${otro.apellido} se dieron la mano (moral +3 a cada uno).` };
      }
      if (opcion === "multar") {
        return {
          ...vacio,
          moral: [{ jugadorId: p.id, delta: -10 }],
          moralPlantilla: 2,
          dinero: VESTUARIO.multa,
          conceptoDinero: "Multa disciplinaria",
          resultado: `Multa a ${p.apellido} (moral −10). El grupo respeta la mano firme (moral +2).`,
        };
      }
      return { ...vacio, moral: [{ jugadorId: otro.id, delta: -6 }, { jugadorId: p.id, delta: -2 }], moralPlantilla: -1, resultado: `La bronca quedó sin resolver: ${otro.apellido} se siente solo (moral −6) y el ambiente se resiente.` };
    }
    case "cena_equipo": {
      if (opcion === "cena") return { ...vacio, moralPlantilla: 6, dinero: -VESTUARIO.costeCena, conceptoDinero: "Cena de equipo", resultado: "La cena sentó de maravilla: el grupo vuelve a reírse (moral +6 a toda la plantilla)." };
      if (opcion === "libre") return { ...vacio, moralPlantilla: 3, resultado: "La tarde libre alivió algo la presión (moral +3 a toda la plantilla)." };
      return { ...vacio, moralPlantilla: -2, resultado: "Nadie dijo nada y la racha siguió pesando (moral −2 a toda la plantilla)." };
    }
    case "charla_lider": {
      if (!p) return vacio;
      if (opcion === "dejar") return { ...vacio, moral: [{ jugadorId: p.id, delta: 4 }], moralPlantilla: 3, resultado: `${apellido} habló al grupo y se hizo el silencio (moral +3 a toda la plantilla).` };
      if (opcion === "yo") return { ...vacio, moralPlantilla: 2, resultado: "Hablaste tú al grupo: mensaje claro, sin sobresaltos (moral +2 a toda la plantilla)." };
      return { ...vacio, moral: [{ jugadorId: p.id, delta: -4 }], resultado: `${apellido} se quedó con la palabra en la boca (moral −4).` };
    }
  }
}
