import type { Transaction } from "@electric-sql/pglite";
import { uniforme, type Rng } from "@/motor";
import { crearOfertaBot, importeContra, ventanaAbierta } from "@/dominio/mercado";
import { OFERTAS, PLANTILLA } from "@/dominio/reglas";
import { bdLocal } from "./bd";
import { publicarEvento } from "./grada";
import { movimiento } from "./liga";
import { ErrorMercado, reponerBot } from "./mercado";
import { publicarNoticia } from "./noticias";

type Posicion = "POR" | "DEF" | "MED" | "DEL";

export interface OfertaRecibida {
  id: number;
  jugadorId: string;
  jugador: string;
  posicion: Posicion;
  media: number;
  comprador: string;
  importe: number;
  valor: number;
  motivo: "en_venta" | "interes";
  caduca: number;
}

async function ventana(tx: Transaction): Promise<{ abierta: boolean; temporadaId: number; jugadas: number }> {
  const t = (
    await tx.query<{ id: number; fase: string; jugadas: number }>(
      `select t.id, t.fase,
              coalesce((select max(jornada) from partidos p where p.temporada_id = t.id and p.competicion = 'liga'
                         and not exists (select 1 from partidos q where q.temporada_id = t.id and q.competicion = 'liga' and q.jornada = p.jornada and q.estado <> 'finalizado')), 0)::int as jugadas
         from temporadas t where t.actual`,
    )
  ).rows[0];
  return { abierta: ventanaAbierta(t.jugadas, t.fase), temporadaId: t.id, jugadas: t.jugadas };
}

/** Traspasa un jugador del mánager a otro club y deja constancia. */
async function ejecutarVenta(tx: Transaction, o: { id: number; clubId: string; compradorId: string; jugadorId: string; importe: number }, temporadaId: number, jornada: number | null): Promise<string> {
  const plantilla = (
    await tx.query<{ n: number }>("select count(*)::int as n from jugadores where club_id = $1 and ficha = 'primer_equipo' and not retirado", [o.clubId])
  ).rows[0].n;
  if (plantilla <= PLANTILLA.minimoDisponibles) {
    throw new ErrorMercado(`No puedes vender: te quedarías con menos de ${PLANTILLA.minimoDisponibles} jugadores en el primer equipo. Ficha antes a otro.`);
  }
  const j = (
    await tx.query<{ nombre: string; apellido: string; media: number; posicion: Posicion; edad: number }>(
      `select nombre, apellido, media::float8 as media, posicion,
              date_part('year', age((select inicio from temporadas where actual), fecha_nacimiento))::int as edad
         from jugadores where id = $1`,
      [o.jugadorId],
    )
  ).rows[0];
  const comprador = (await tx.query<{ nombre: string }>("select nombre from clubes where id = $1", [o.compradorId])).rows[0].nombre;
  await tx.query("update jugadores set club_id = $2, precio_venta = null, dorsal = null, foco = null where id = $1", [o.jugadorId, o.compradorId]);
  await movimiento(tx, o.clubId, temporadaId, jornada, "Traspasos", o.importe);
  await movimiento(tx, o.compradorId, temporadaId, jornada, "Fichajes", -o.importe);
  await quitarDelOnce(tx, o.clubId, o.jugadorId);
  const nombre = `${j.nombre} ${j.apellido}`;
  await publicarNoticia(tx, o.clubId, "venta", `Vendido: ${nombre}`, `${comprador} paga ${o.importe.toLocaleString("es-ES")} € por su traspaso.`, jornada);
  await publicarEvento(tx, o.clubId, { tipo: "venta", jugador: nombre, posicion: j.posicion, media: j.media, edad: j.edad, precio: o.importe, comprador });
  // Las demás ofertas por ese jugador ya no valen.
  await tx.query("update ofertas_mercado set estado = 'caducada', resultado = 'El jugador ya no está en el club.' where jugador_id = $1 and estado = 'pendiente' and id <> $2", [o.jugadorId, o.id]);
  return nombre;
}

async function quitarDelOnce(tx: Transaction, clubId: string, jugadorId: string): Promise<void> {
  await tx.query(
    `update clubes set planteamiento = jsonb_set(jsonb_set(planteamiento,
        '{once}', (select coalesce(jsonb_agg(case when x = to_jsonb($2::text) then 'null'::jsonb else x end), '[]') from jsonb_array_elements(planteamiento->'once') x)),
        '{banquillo}', (select coalesce(jsonb_agg(x), '[]') from jsonb_array_elements(planteamiento->'banquillo') x where x <> to_jsonb($2::text)))
      where id = $1 and planteamiento is not null`,
    [clubId, jugadorId],
  );
}

export async function ofertasRecibidas(clubId: string): Promise<OfertaRecibida[]> {
  const bd = await bdLocal();
  return (
    await bd.query<OfertaRecibida>(
      `select o.id::int as id, j.id as "jugadorId", j.nombre || ' ' || j.apellido as jugador, j.posicion, j.media::float8 as media,
              c.nombre as comprador, o.importe::float8 as importe, j.valor_mercado::float8 as valor, o.motivo, o.caduca_jornada::int as caduca
         from ofertas_mercado o join jugadores j on j.id = o.jugador_id join clubes c on c.id = o.comprador_id
        where o.club_id = $1 and o.estado = 'pendiente' order by o.id`,
      [clubId],
    )
  ).rows;
}

async function ofertaPendiente(tx: Transaction, clubId: string, id: number) {
  const o = (
    await tx.query<{ id: number; clubId: string; compradorId: string; jugadorId: string; importe: number; techo: number }>(
      `select o.id::int as id, o.club_id as "clubId", o.comprador_id as "compradorId", o.jugador_id as "jugadorId", o.importe::float8 as importe, o.techo::float8 as techo
         from ofertas_mercado o join jugadores j on j.id = o.jugador_id
        where o.id = $1 and o.club_id = $2 and o.estado = 'pendiente' and j.club_id = $2 for update of o`,
      [id, clubId],
    )
  ).rows[0];
  if (!o) throw new ErrorMercado("Esa oferta ya no está vigente.");
  const v = await ventana(tx);
  if (!v.abierta) throw new ErrorMercado("La ventana de traspasos está cerrada: no se puede cerrar la operación.");
  return { o, v };
}

export async function aceptarOfertaJugador(clubId: string, id: number): Promise<string> {
  const bd = await bdLocal();
  return bd.transaction(async (tx) => {
    const { o, v } = await ofertaPendiente(tx, clubId, id);
    const nombre = await ejecutarVenta(tx, o, v.temporadaId, v.jugadas || null);
    await tx.query("update ofertas_mercado set estado = 'aceptada', resultado = 'Traspaso cerrado.' where id = $1", [id]);
    return `${nombre} traspasado por ${o.importe.toLocaleString("es-ES")} €.`;
  });
}

export async function rechazarOfertaJugador(clubId: string, id: number): Promise<void> {
  const bd = await bdLocal();
  await bd.transaction(async (tx) => {
    const r = await tx.query("update ofertas_mercado set estado = 'rechazada', resultado = 'Rechazada por el mánager.' where id = $1 and club_id = $2 and estado = 'pendiente'", [id, clubId]);
    if (r.affectedRows === 0) throw new ErrorMercado("Esa oferta ya no está vigente.");
  });
}

/** Contraoferta única: si cabe en lo que el comprador está dispuesto a pagar, se cierra; si no, se retira. */
export async function contraofertarJugador(clubId: string, id: number, porcentaje: number): Promise<{ cerrada: boolean; texto: string }> {
  if (!OFERTAS.contraofertas.includes(porcentaje)) throw new ErrorMercado("Esa subida no es válida.");
  const bd = await bdLocal();
  return bd.transaction(async (tx) => {
    const { o, v } = await ofertaPendiente(tx, clubId, id);
    const contra = importeContra(o.importe, porcentaje);
    const comprador = (await tx.query<{ nombre: string }>("select nombre from clubes where id = $1", [o.compradorId])).rows[0].nombre;
    if (contra <= o.techo) {
      const nombre = await ejecutarVenta(tx, { ...o, importe: contra }, v.temporadaId, v.jugadas || null);
      await tx.query("update ofertas_mercado set estado = 'aceptada', importe = $2, resultado = 'Aceptó la contraoferta.' where id = $1", [id, contra]);
      return { cerrada: true, texto: `${comprador} acepta tu contraoferta: ${nombre} se va por ${contra.toLocaleString("es-ES")} €.` };
    }
    await tx.query("update ofertas_mercado set estado = 'rechazada', resultado = 'Retiró la oferta tras la contraoferta.' where id = $1", [id]);
    return { cerrada: false, texto: `${comprador} se levanta de la mesa: pediste demasiado y retira la oferta.` };
  });
}

/** Cada jornada: caducan las ofertas viejas, llegan nuevas y los bots se compran jugadores entre ellos. */
export async function moverMercado(tx: Transaction, jornada: number, rng: Rng): Promise<void> {
  await tx.query("update ofertas_mercado set estado = 'caducada', resultado = 'Sin respuesta a tiempo.' where estado = 'pendiente' and caduca_jornada < $1", [jornada]);
  const v = await ventana(tx);
  if (!v.abierta) return;
  const bots = (await tx.query<{ id: string }>("select c.id from clubes c join grupos g on g.id = c.grupo_id where g.abierto and c.manager_id is null")).rows.map((b) => b.id);
  if (bots.length === 0) return;

  // Ofertas por los jugadores del mánager.
  const managers = (await tx.query<{ id: string }>("select id from clubes where manager_id is not null")).rows;
  for (const m of managers) {
    const pendientes = (await tx.query<{ n: number }>("select count(*)::int as n from ofertas_mercado where club_id = $1 and estado = 'pendiente'", [m.id])).rows[0].n;
    let hueco = OFERTAS.maximoPendientes - pendientes;
    const jugadores = (
      await tx.query<{ id: string; nombre: string; apellido: string; precio: number | null; valor: number; clave: boolean }>(
        `select id, nombre, apellido, precio_venta::float8 as precio, valor_mercado::float8 as valor,
                id in (select id from jugadores where club_id = $1 and ficha = 'primer_equipo' and not retirado order by media desc limit $2) as clave
           from jugadores j where club_id = $1 and not retirado and ficha = 'primer_equipo'
             and not exists (select 1 from ofertas_mercado o where o.jugador_id = j.id and o.estado = 'pendiente')`,
        [m.id, OFERTAS.clave],
      )
    ).rows;
    for (const j of jugadores) {
      if (hueco <= 0) break;
      let probabilidad = 0;
      if (j.precio != null) {
        const ratio = j.precio / Math.max(1, j.valor);
        probabilidad = Math.max(0, Math.min(0.35, 0.35 * ((1.3 - ratio) / 0.3)));
      } else if (j.clave) probabilidad = OFERTAS.probabilidadInteres;
      if (rng() >= probabilidad) continue;
      const comprador = bots[Math.floor(rng() * bots.length)];
      const oferta = crearOfertaBot(rng, j);
      const nombreComprador = (await tx.query<{ n: string }>("select nombre as n from clubes where id = $1", [comprador])).rows[0].n;
      await tx.query(
        `insert into ofertas_mercado (club_id, comprador_id, jugador_id, temporada_id, importe, techo, motivo, jornada, caduca_jornada)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [m.id, comprador, j.id, v.temporadaId, oferta.importe, oferta.techo, oferta.motivo, jornada, jornada + OFERTAS.duracionJornadas],
      );
      await publicarNoticia(tx, m.id, "venta", oferta.motivo === "interes" ? `${nombreComprador} se interesa por ${j.apellido}` : `Oferta por ${j.nombre} ${j.apellido}`,
        `${nombreComprador} ofrece ${oferta.importe.toLocaleString("es-ES")} €. Tienes ${OFERTAS.duracionJornadas} jornadas para responder en el mercado.`, jornada);
      hueco--;
    }
  }

  // Movimiento entre bots: se llevan los transferibles de los demás.
  const enVenta = (
    await tx.query<{ id: string; club: string; precio: number; nombre: string; apellido: string; media: number }>(
      `select j.id, j.club_id as club, j.precio_venta::float8 as precio, j.nombre, j.apellido, j.media::float8 as media
         from jugadores j where j.club_id = any($1::uuid[]) and j.precio_venta is not null order by j.media desc`,
      [bots],
    )
  ).rows;
  let avisado = false;
  for (const j of enVenta) {
    if (rng() >= OFERTAS.traspasoEntreBots * uniforme(rng, 0.5, 1.5)) continue;
    const posibles = bots.filter((b) => b !== j.club);
    const comprador = posibles[Math.floor(rng() * posibles.length)];
    if (!comprador) continue;
    const plantilla = (await tx.query<{ n: number }>("select count(*)::int as n from jugadores where club_id = $1 and not retirado", [comprador])).rows[0].n;
    if (plantilla >= 24) continue;
    await tx.query("update jugadores set club_id = $2, precio_venta = null, dorsal = null, foco = null where id = $1", [j.id, comprador]);
    await movimiento(tx, comprador, v.temporadaId, jornada, "Fichajes", -j.precio);
    await movimiento(tx, j.club, v.temporadaId, jornada, "Traspasos", j.precio);
    await quitarDelOnce(tx, j.club, j.id);
    await reponerBot(tx, j.club, rng);
    if (!avisado) {
      const nombres = (await tx.query<{ vende: string; compra: string }>("select (select nombre from clubes where id = $1) as vende, (select nombre from clubes where id = $2) as compra", [j.club, comprador])).rows[0];
      for (const m of managers) {
        await publicarNoticia(tx, m.id, "fichaje", `Mercado: ${nombres.compra} ficha a ${j.nombre} ${j.apellido}`,
          `Se lo lleva a ${nombres.vende} por ${j.precio.toLocaleString("es-ES")} €. Si lo tenías fichado, llegas tarde.`, jornada);
      }
      avisado = true;
    }
  }
}
