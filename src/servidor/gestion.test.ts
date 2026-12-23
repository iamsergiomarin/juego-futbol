import { beforeAll, describe, expect, it } from "vitest";

process.env.DATOS_LOCALES = "memoria";

describe("gestión deportiva en una partida local", () => {
  let clubId: string;
  let m: {
    liga: typeof import("./liga");
    consultas: typeof import("./consultas");
    plantilla: typeof import("./plantilla");
    mercado: typeof import("./mercado");
    temporada: typeof import("./temporada");
    bd: Awaited<ReturnType<typeof import("./bd").bdLocal>>;
    tactica: typeof import("@/dominio/tactica");
  };

  beforeAll(async () => {
    const mundo = await import("./mundo");
    m = {
      liga: await import("./liga"),
      consultas: await import("./consultas"),
      plantilla: await import("./plantilla"),
      mercado: await import("./mercado"),
      temporada: await import("./temporada"),
      bd: await (await import("./bd")).bdLocal(),
      tactica: await import("@/dominio/tactica"),
    };
    clubId = await mundo.crearPartidaLocal(
      { nombreManager: "Sergio", nombreClub: "Real Valladolid", abreviatura: "RVA", ciudad: "Valladolid", colorPrincipal: "#8a1fd1", colorSecundario: "#ffffff" },
      21,
    );
  }, 60_000);

  it("el entrenamiento solo deja cambiar ayer, hoy y mañana y los días pasan de uno en uno", async () => {
    const antes = await m.plantilla.planEntrenamiento(m.bd, clubId);
    const intento = { ...antes, martes: { enfoque: "fisico" as const, intensidad: "intensa" as const }, jueves: { enfoque: "recuperacion" as const, intensidad: "suave" as const } };
    // Antes de jugar la primera jornada es lunes: se abren domingo, lunes y martes.
    expect((await m.plantilla.estadoSemana(m.bd)).hoy).toBe("lunes");
    await m.plantilla.guardarEntrenamiento(clubId, intento, {});
    const guardado = await m.plantilla.planEntrenamiento(m.bd, clubId);
    expect(guardado.martes.intensidad).toBe("intensa");
    expect(guardado.jueves).toEqual(antes.jueves);
    // Tras el partido del lunes, cada día que pasa abre el siguiente.
    await m.liga.jugarSiguienteJornada();
    expect((await m.plantilla.estadoSemana(m.bd)).hoy).toBe("martes");
    expect(await m.liga.pasarDia()).toBe(true);
    expect((await m.plantilla.estadoSemana(m.bd)).hoy).toBe("miercoles");
    await m.liga.pasarDia();
    await m.liga.pasarDia();
    expect((await m.plantilla.estadoSemana(m.bd)).hoy).toBe("viernes");
    await m.liga.pasarDia();
    expect((await m.plantilla.estadoSemana(m.bd)).hoy).toBe("sabado");
    expect(await m.liga.pasarDia()).toBe(false);
    // El partido del sábado reinicia la cuenta y deja el domingo por entrenar.
    await m.liga.jugarSiguienteJornada();
    const semana = await m.plantilla.estadoSemana(m.bd);
    expect(semana.hoy).toBe("domingo");
    expect(semana.diasPendientes).toBe(1);
  });

  it("guarda un planteamiento propio y rechaza uno inválido", async () => {
    const js = await m.plantilla.jugadoresEstado(m.bd, clubId);
    const { once, banquillo } = m.tactica.alineacionAutomatica(m.plantilla.alineables(js), "4-3-3");
    await m.plantilla.guardarPlanteamiento(clubId, { formacion: "4-3-3", once, banquillo, mentalidad: "ofensiva", presion: "alta", condicionales: [] });
    expect((await m.plantilla.planteamientoClub(m.bd, clubId)).formacion).toBe("4-3-3");
    await expect(
      m.plantilla.guardarPlanteamiento(clubId, { formacion: "4-4-2", once: once.slice(0, 10), banquillo, mentalidad: "equilibrada", presion: "normal", condicionales: [] }),
    ).rejects.toThrow("Falta completar el once");
  });

  it("el partido usa el planteamiento guardado", async () => {
    const { equipo } = await m.plantilla.equipoParaPartido(m.bd, clubId);
    expect(equipo.titulares.filter((j) => j.posicion === "DEL")).toHaveLength(3);
    expect(equipo.tactica).toEqual({ mentalidad: "ofensiva", presion: "alta" });
  });

  it("ficha un agente libre en pretemporada y no permite traspasos con la ventana cerrada", async () => {
    const libres = (await m.mercado.ofertasMercado(clubId, { tipo: "libres" })).filter((j) => !j.reacio);
    expect(libres.length).toBeGreaterThan(10);
    const cajaAntes = (await m.mercado.estadoMercado(clubId)).caja;
    await m.mercado.ficharJugador(clubId, libres[0].id, 2);
    expect((await m.plantilla.jugadoresEstado(m.bd, clubId)).some((j) => j.id === libres[0].id)).toBe(true);
    expect((await m.mercado.estadoMercado(clubId)).caja).toBeLessThan(cajaAntes);

    await m.liga.jugarJornadas(3);
    const transferibles = (await m.mercado.ofertasMercado(clubId, { tipo: "transferibles" })).filter((j) => !j.reacio);
    if (transferibles.length > 0) {
      await expect(m.mercado.ficharJugador(clubId, transferibles[0].id, 1)).rejects.toThrow("ventana de traspasos está cerrada");
    }
  }, 60_000);

  it("entrena, cansa y recupera a los jugadores entre jornadas", async () => {
    const js = await m.plantilla.jugadoresEstado(m.bd, clubId);
    expect(js.some((j) => j.cansancio > 0 || j.forma !== 50)).toBe(true);
    const noticias = await m.bd.query<{ n: number }>("select count(*)::int as n from noticias where club_id = $1 and tipo = 'entrenamiento'", [clubId]);
    expect(noticias.rows[0].n).toBeGreaterThan(0);
  });

  it("renueva contratos con lo que pide el jugador", async () => {
    const [j] = await m.plantilla.jugadoresEstado(m.bd, clubId);
    const hasta = await m.mercado.renovarContrato(clubId, j.id, 3);
    expect(hasta).toBeGreaterThanOrEqual(4);
  });

  it("termina la liga, juega el playoff y asciende al campeón a Cuarta con rivales nuevos", async () => {
    await m.liga.jugarJornadas(100);
    const r = (await m.temporada.resumenTemporada(clubId))!;
    expect(r.fase).toBe("terminada");
    expect(r.playoff.map((p) => p.ronda)).toEqual(["Semifinal", "Semifinal", "Final", "Cruce de ascenso"]);
    expect(r.playoff.every((p) => p.ganador)).toBe(true);

    // La directiva fijó un objetivo al empezar y lo recuerda entre consultas.
    const directiva = await (await import("./directiva")).objetivoDelClub(m.bd, clubId);
    expect(directiva.objetivo).toBeGreaterThanOrEqual(2);
    expect(directiva.confianza).toBe(60);

    // El derbi del club se juega dos veces en la liga y deja su noticia.
    const derbis = await m.bd.query<{ n: number }>("select count(*)::int as n from noticias where club_id = $1 and (titulo like 'Derbi %' or titulo like 'Tablas en el derbi%')", [clubId]);
    expect(derbis.rows[0].n).toBe(2);

    // Forzamos el campeonato para probar el ascenso.
    await m.bd.query("update clasificacion set puntos = 200 where club_id = $1", [clubId]);
    expect((await m.temporada.resumenTemporada(clubId))!.desenlace).toBe("campeon");
    const numero = await m.temporada.nuevaTemporada(clubId);
    expect(numero).toBe(2);
    const cab = (await m.consultas.cabeceraClub(clubId))!;
    expect(cab.division).toBe("Cuarta");
    const tabla = await m.consultas.clasificacion(cab.grupoId);
    expect(tabla).toHaveLength(20);
    expect(tabla.every((f) => f.jugados === 0)).toBe(true);
    expect(await m.consultas.partidosClub(clubId, "pendientes", 50)).toHaveLength(38);
    const eco = await m.consultas.resumenEconomia(clubId);
    expect(eco.porConcepto.some((c) => c.concepto === "Prima de ascenso" && c.importe > 0)).toBe(true);
    const premio = await m.bd.query<{ n: number }>("select count(*)::int as n from movimientos where club_id = $1 and concepto = 'Premio de la directiva por el objetivo' and importe > 0", [clubId]);
    expect(premio.rows[0].n).toBe(1);
    // Campeón: objetivo superado, más confianza y objetivo nuevo para la temporada siguiente.
    const despues = await (await import("./directiva")).objetivoDelClub(m.bd, clubId);
    expect(despues.confianza).toBe(75);
    await expect(m.temporada.nuevaTemporada(clubId)).rejects.toThrow("todavía no ha terminado");
  }, 180_000);
  it("las decisiones del vestuario cambian la moral y las no respondidas caducan", async () => {
    const vestuario = await import("./vestuario");
    const j = (await m.bd.query<{ id: string; moral: number }>("select id, moral from jugadores where club_id = $1 and ficha = 'primer_equipo' order by media desc limit 1", [clubId])).rows[0];
    await m.bd.query("update jugadores set moral = 40 where id = $1", [j.id]);
    const crear = async () =>
      (
        await m.bd.query<{ id: number }>(
          `insert into decisiones_club (club_id, tipo, jugador_id, titulo, texto, opciones)
           values ($1, 'suplente_descontento', $2, 'Prueba', 'Prueba', '[{"id":"hablar","texto":"a","detalle":"b"}]') returning id::int as id`,
          [clubId, j.id],
        )
      ).rows[0].id;
    const id = await crear();
    await expect(vestuario.decidirEnVestuario(clubId, id, "inventada")).rejects.toThrow("no es válida");
    await vestuario.decidirEnVestuario(clubId, id, "hablar");
    const tras = (await m.bd.query<{ moral: number }>("select moral from jugadores where id = $1", [j.id])).rows[0].moral;
    expect(tras).toBeGreaterThan(40);
    await expect(vestuario.decidirEnVestuario(clubId, id, "hablar")).rejects.toThrow("ya está resuelta");

    // Sin respuesta, al caducar se aplica «ignorar»: la moral baja.
    await m.bd.query("update jugadores set moral = 40 where id = $1", [j.id]);
    const pendiente = await crear();
    await m.bd.transaction((tx) => vestuario.resolverCaducadas(tx));
    expect((await m.bd.query<{ moral: number }>("select moral from jugadores where id = $1", [j.id])).rows[0].moral).toBeLessThan(40);
    expect((await m.bd.query<{ estado: string }>("select estado from decisiones_club where id = $1", [pendiente])).rows[0].estado).toBe("resuelta");
    const datos = await vestuario.datosVestuario(m.bd, clubId);
    expect(datos.plantilla.length).toBeGreaterThan(14);
    expect(datos.textoAmbiente.length).toBeGreaterThan(0);
  });
  it("las ofertas por tus jugadores se aceptan, se contraofertan o caducan", async () => {
    const ofertas = await import("./ofertas");
    const bots = (await m.bd.query<{ id: string }>("select id from clubes where manager_id is null limit 1")).rows[0].id;
    const jugadores = (await m.bd.query<{ id: string }>("select id from jugadores where club_id = $1 and ficha = 'primer_equipo' and not retirado order by media desc limit 3", [clubId])).rows.map((r) => r.id);
    const crear = async (jugador: string, importe: number, techo: number, caduca = 99) =>
      (
        await m.bd.query<{ id: number }>(
          `insert into ofertas_mercado (club_id, comprador_id, jugador_id, importe, techo, motivo, jornada, caduca_jornada)
           values ($1, $2, $3, $4, $5, 'interes', 1, $6) returning id::int as id`,
          [clubId, bots, jugador, importe, techo, caduca],
        )
      ).rows[0].id;

    // Aceptar: el jugador cambia de club y entra el dinero.
    const a = await crear(jugadores[0], 500_000, 600_000);
    await ofertas.aceptarOfertaJugador(clubId, a);
    expect((await m.bd.query<{ club_id: string }>("select club_id from jugadores where id = $1", [jugadores[0]])).rows[0].club_id).toBe(bots);
    await expect(ofertas.aceptarOfertaJugador(clubId, a)).rejects.toThrow("ya no está vigente");

    // Contraoferta que cabe en el techo: se cierra a ese precio.
    const b = await crear(jugadores[1], 100_000, 125_000);
    const r1 = await ofertas.contraofertarJugador(clubId, b, 20);
    expect(r1.cerrada).toBe(true);

    // Contraoferta que se pasa: el comprador se retira y el jugador se queda.
    const c = await crear(jugadores[2], 100_000, 105_000);
    const r2 = await ofertas.contraofertarJugador(clubId, c, 30);
    expect(r2.cerrada).toBe(false);
    expect((await m.bd.query<{ club_id: string }>("select club_id from jugadores where id = $1", [jugadores[2]])).rows[0].club_id).toBe(clubId);

    // Las que nadie responde caducan al avanzar el calendario.
    const otro = (await m.bd.query<{ id: string }>("select id from jugadores where club_id = $1 and not retirado limit 1", [clubId])).rows[0].id;
    const d = await crear(otro, 10_000, 20_000, 0);
    await m.bd.transaction((tx) => ofertas.moverMercado(tx, 5, () => 0.99));
    expect((await m.bd.query<{ estado: string }>("select estado from ofertas_mercado where id = $1", [d])).rows[0].estado).toBe("caducada");
    expect((await ofertas.ofertasRecibidas(clubId)).length).toBe(0);
  });
});
