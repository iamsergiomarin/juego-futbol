import { beforeAll, describe, expect, it } from "vitest";

process.env.DATOS_LOCALES = "memoria";

describe("partido en directo del mánager", () => {
  let clubId: string;
  let bd: Awaited<ReturnType<typeof import("./bd").bdLocal>>;
  let directo: typeof import("./directo");
  let liga: typeof import("./liga");

  beforeAll(async () => {
    const mundo = await import("./mundo");
    bd = await (await import("./bd")).bdLocal();
    directo = await import("./directo");
    liga = await import("./liga");
    clubId = await mundo.crearPartidaLocal(
      { nombreManager: "Sergio", nombreClub: "Real Valladolid", abreviatura: "RVA", ciudad: "Valladolid", colorPrincipal: "#8a1fd1", colorSecundario: "#ffffff" },
      33,
    );
  }, 60_000);

  it("el partido avanza, se detiene en los goles y admite órdenes", async () => {
    await liga.asegurarCalendario();
    await directo.iniciarDirecto(clubId);
    let v = (await directo.vistaDirecto(bd, clubId))!;
    expect(v.minuto).toBe(0);
    expect(v.titulares.length).toBe(11);

    await directo.avanzarDirecto(clubId, "minuto", 10);
    v = (await directo.vistaDirecto(bd, clubId))!;
    expect(v.minuto).toBe(10);

    // Una vista repetida es idéntica: el partido se reconstruye igual.
    const otra = (await directo.vistaDirecto(bd, clubId))!;
    expect(otra.eventos).toEqual(v.eventos);

    await directo.ordenarDirecto(clubId, { tipo: "tactica", mentalidad: "ofensiva", presion: "alta" });
    await expect(directo.ordenarDirecto(clubId, { tipo: "cambio", saleId: "no-existe", entraId: "tampoco" })).rejects.toThrow();
    await directo.avanzarDirecto(clubId, "final");
    v = (await directo.vistaDirecto(bd, clubId))!;
    expect(v.minuto).toBeGreaterThan(10);
    expect(v.mentalidad === "ofensiva" || v.minuto < 90).toBe(true);
  });

  it("al cerrar la jornada vale lo que pasó en el directo", async () => {
    // «Hasta el final» se detiene en cada gol: se repite hasta que acaba.
    for (let i = 0; i < 40 && !(await directo.vistaDirecto(bd, clubId))!.terminado; i++) await directo.avanzarDirecto(clubId, "final");
    const antes = (await directo.vistaDirecto(bd, clubId))!;
    const partido = (await bd.query<{ partido_id: string }>("select partido_id from partidos_directo where club_id = $1", [clubId])).rows[0].partido_id;
    await liga.jugarSiguienteJornada();
    const p = (await bd.query<{ goles_local: number; goles_visitante: number; estado: string }>("select goles_local, goles_visitante, estado from partidos where id = $1", [partido])).rows[0];
    expect(p.estado).toBe("finalizado");
    expect(antes.terminado).toBe(true);
    expect([p.goles_local, p.goles_visitante]).toEqual(antes.goles);
    expect(await directo.hayDirecto(bd, clubId)).toBe(false);
  });
  it("un club sin jugadores sale al campo con un once de relleno y no rompe el partido", async () => {
    await bd.query("update jugadores set club_id = null where club_id = $1", [clubId]);
    await bd.query("update clubes set planteamiento = null where id = $1", [clubId]);
    await directo.iniciarDirecto(clubId);
    const v0 = (await directo.vistaDirecto(bd, clubId))!;
    expect(v0.titulares.length).toBe(11);
    for (let i = 0; i < 60 && !(await directo.vistaDirecto(bd, clubId))!.terminado; i++) await directo.avanzarDirecto(clubId, "final");
    expect((await directo.vistaDirecto(bd, clubId))!.terminado).toBe(true);
    await expect(liga.jugarSiguienteJornada()).resolves.not.toBeNull();
  });
});
