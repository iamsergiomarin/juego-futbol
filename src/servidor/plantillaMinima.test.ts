import { beforeAll, describe, expect, it } from "vitest";
import { crearRng } from "@/motor";

process.env.DATOS_LOCALES = "memoria";

describe("plantilla mínima del primer equipo", () => {
  let clubId: string;
  let bd: Awaited<ReturnType<typeof import("./bd").bdLocal>>;
  let minima: typeof import("./plantillaMinima");
  let directo: typeof import("./directo");

  const cuantos = async () => (await bd.query<{ n: number }>("select count(*)::int as n from jugadores where club_id = $1 and not retirado", [clubId])).rows[0].n;

  beforeAll(async () => {
    const mundo = await import("./mundo");
    bd = await (await import("./bd")).bdLocal();
    minima = await import("./plantillaMinima");
    directo = await import("./directo");
    clubId = await mundo.crearPartidaLocal(
      { nombreManager: "Sergio", nombreClub: "Real Valladolid", abreviatura: "RVA", ciudad: "Valladolid", colorPrincipal: "#8a1fd1", colorSecundario: "#ffffff" },
      52,
    );
  }, 60_000);

  it("no toca una plantilla completa", async () => {
    await minima.asegurarPlantilla(clubId);
    expect(await cuantos()).toBe(22);
  });

  it("al cambiar de temporada con todos los contratos vencidos conserva 16 jugadores", async () => {
    const temporada = await import("./temporada");
    await bd.query("update jugadores set contrato_hasta = 1 where club_id = $1", [clubId]);
    await bd.query("update temporadas set fase = 'terminada'");
    expect(await temporada.nuevaTemporada(clubId)).toBe(2);
    expect(await cuantos()).toBe(16);
    const sinPortero = await bd.query("select 1 from jugadores where club_id = $1 and posicion = 'POR'", [clubId]);
    expect(sinPortero.rows).toHaveLength(2);
  }, 60_000);

  it("repara una partida sin jugadores y descarta el directo guardado con el equipo vacío", async () => {
    await bd.query("update jugadores set club_id = null, contrato_hasta = 1 where club_id = $1", [clubId]);
    await directo.iniciarDirecto(clubId);
    await bd.query("update partidos_directo set local = jsonb_set(local, '{titulares}', '[]'), visitante = jsonb_set(visitante, '{titulares}', '[]')");
    await minima.asegurarPlantilla(clubId);
    expect(await cuantos()).toBe(16);
    expect(await directo.hayDirecto(bd, clubId)).toBe(false);
    await minima.asegurarPlantilla(clubId);
    expect(await cuantos()).toBe(16);
  });

  it("los bots reponen a sus retirados", async () => {
    const bot = (await bd.query<{ id: string }>("select id from clubes where manager_id is null limit 1")).rows[0].id;
    await bd.query("update jugadores set retirado = true, club_id = null where club_id = $1 and posicion = 'DEL'", [bot]);
    await bd.transaction((tx) => minima.completarPlantillaBot(tx, crearRng(3), bot));
    const { rows } = await bd.query<{ n: number }>("select count(*)::int as n from jugadores where club_id = $1", [bot]);
    expect(rows[0].n).toBe(20);
  });
});
