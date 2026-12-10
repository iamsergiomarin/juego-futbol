import type { PGlite, Transaction } from "@electric-sql/pglite";
import { confianzaTras, objetivoPorFuerza, veredicto } from "@/dominio/directiva";
import { DIRECTIVA, LIGA } from "@/dominio/reglas";
import { movimiento } from "./liga";
import { publicarNoticia } from "./noticias";

type Consulta = PGlite | Transaction;

/**
 * Objetivo de la temporada: acabar entre los N primeros. Se fija la primera vez que se consulta
 * según el puesto del club por fuerza de plantilla dentro de su grupo, y se guarda.
 */
export async function objetivoDelClub(bd: Consulta, clubId: string): Promise<{ objetivo: number; confianza: number }> {
  const guardado = (await bd.query<{ o: number | null; c: number }>("select objetivo_posicion as o, confianza_directiva as c from clubes where id = $1", [clubId])).rows[0];
  if (guardado.o != null) return { objetivo: guardado.o, confianza: guardado.c };
  const fuerza = (
    await bd.query<{ id: string; f: number }>(
      `select c.id, coalesce(avg(j.media), 0)::float8 as f
         from clubes c
         left join lateral (select media from jugadores where club_id = c.id and not retirado order by media desc limit $2) j on true
        where c.grupo_id = (select grupo_id from clubes where id = $1)
        group by c.id`,
      [clubId, DIRECTIVA.jugadoresParaFuerza],
    )
  ).rows;
  fuerza.sort((a, b) => b.f - a.f || a.id.localeCompare(b.id));
  const puesto = Math.max(1, fuerza.findIndex((x) => x.id === clubId) + 1);
  const objetivo = objetivoPorFuerza(puesto, Math.max(fuerza.length, LIGA.equiposPorGrupo));
  await bd.query("update clubes set objetivo_posicion = $2 where id = $1", [clubId, objetivo]);
  return { objetivo, confianza: guardado.c };
}

/** Al terminar la temporada: veredicto, premio o castigo, y objetivo nuevo para la siguiente. */
export async function evaluarDirectiva(tx: Transaction, clubId: string, temporada: { id: number; numero: number }, posicion: number): Promise<void> {
  const { objetivo, confianza } = await objetivoDelClub(tx, clubId);
  const v = veredicto(posicion, objetivo);
  const nueva = confianzaTras(confianza, v);
  const popularidad = DIRECTIVA.popularidad[v];
  await tx.query(
    "update clubes set confianza_directiva = $2, objetivo_posicion = null, popularidad = greatest(0, least(100, popularidad + $3)) where id = $1",
    [clubId, nueva, popularidad],
  );
  const premio = v === "superado" ? DIRECTIVA.bonoSuperado : v === "cumplido" ? DIRECTIVA.bonoCumplido : 0;
  if (premio > 0) await movimiento(tx, clubId, temporada.id, null, "Premio de la directiva por el objetivo", premio);
  const titulo = v === "fallado" ? "La directiva no está contenta" : v === "superado" ? "Objetivo superado" : "Objetivo cumplido";
  const texto =
    v === "fallado"
      ? `Se pedía acabar entre los ${objetivo} primeros y terminamos ${posicion}.º. La confianza de la directiva baja a ${nueva}.`
      : `Se pedía acabar entre los ${objetivo} primeros y terminamos ${posicion}.º. La directiva premia el trabajo con ${premio.toLocaleString("es-ES")} € y su confianza sube a ${nueva}.`;
  await publicarNoticia(tx, clubId, "temporada", titulo, texto, LIGA.jornadas);
}
