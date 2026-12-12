import type { PGlite, Transaction } from "@electric-sql/pglite";
import { rivalDe } from "@/dominio/rivalidad";

type Consulta = PGlite | Transaction;

/** El rival de siempre del club dentro de su grupo. */
export async function rivalDelClub(bd: Consulta, clubId: string): Promise<{ id: string; nombre: string } | null> {
  const ids = (await bd.query<{ id: string }>("select id::text as id from clubes where grupo_id = (select grupo_id from clubes where id = $1)", [clubId])).rows.map((r) => r.id);
  const rival = rivalDe(ids, clubId);
  if (!rival) return null;
  const r = (await bd.query<{ nombre: string }>("select nombre from clubes where id = $1", [rival])).rows[0];
  return r ? { id: rival, nombre: r.nombre } : null;
}

export async function clubesDelGrupo(bd: Consulta, grupo: number): Promise<string[]> {
  return (await bd.query<{ id: string }>("select id::text as id from clubes where grupo_id = $1", [grupo])).rows.map((r) => r.id);
}
