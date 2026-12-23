import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const raiz = fs.mkdtempSync(path.join(os.tmpdir(), "partidas-"));
const datos = path.join(raiz, "datos");
process.env.DATOS_LOCALES = datos;

const club = (nombreClub: string, abreviatura: string) => ({
  nombreManager: "Sergio", nombreClub, abreviatura, ciudad: "Valladolid", colorPrincipal: "#8a1fd1", colorSecundario: "#ffffff",
});

describe("partidas guardadas", () => {
  let partidas: typeof import("./partidas");
  let bd: typeof import("./bd");
  let consultas: typeof import("./consultas");
  let indice: typeof import("./indicePartidas");

  const nombreAbierto = async () => (await consultas.cabeceraClub((await consultas.managerLocal())!.clubId))!.nombre;

  beforeAll(async () => {
    bd = await import("./bd");
    consultas = await import("./consultas");
    indice = await import("./indicePartidas");
    partidas = await import("./partidas");
    // La partida de las versiones anteriores: directamente en DATOS_LOCALES y sin índice.
    await (await import("./mundo")).crearPartidaLocal(club("Real Pisuerga", "PIS"), 1);
  }, 60_000);

  afterAll(async () => {
    await bd.cerrarBd();
    fs.rmSync(raiz, { recursive: true, force: true });
  });

  it("reconoce la partida de las versiones anteriores sin moverla", async () => {
    const { partidas: lista, ultima } = await partidas.listarPartidas();
    expect(lista).toHaveLength(1);
    expect(ultima?.id).toBe("original");
    expect(ultima?.resumen).toMatchObject({ club: "Real Pisuerga", temporada: 1, jornada: 0, jornadas: 38 });
    expect(fs.existsSync(path.join(datos, "PG_VERSION"))).toBe(true);
  });

  it("crea otra partida y cambia de una a otra sin mezclarlas", async () => {
    const id = await partidas.nuevaPartida(club("Atlético Esgueva", "ESG"), 2);
    expect(await nombreAbierto()).toBe("Atlético Esgueva");
    await (await import("./liga")).jugarSiguienteJornada();
    await partidas.cargarPartida("original");
    expect(await nombreAbierto()).toBe("Real Pisuerga");
    const { partidas: lista, ultima } = await partidas.listarPartidas();
    expect(ultima?.id).toBe("original");
    expect(lista.find((p) => p.id === id)?.resumen).toMatchObject({ club: "Atlético Esgueva", jornada: 1 });
    // Al volver a abrir el juego se continúa por la última.
    await bd.cerrarBd();
    expect(await nombreAbierto()).toBe("Real Pisuerga");
  }, 60_000);

  it("si falla la creación no deja una partida a medias", async () => {
    await expect(partidas.nuevaPartida(club("", ""))).rejects.toThrow();
    expect((await partidas.listarPartidas()).partidas).toHaveLength(2);
    expect(await nombreAbierto()).toBe("Real Pisuerga");
  }, 60_000);

  it("rehace la lista si el índice se estropea", async () => {
    fs.writeFileSync(path.join(`${datos}-partidas`, "partidas.json"), "{esto no es json");
    expect((await partidas.listarPartidas()).partidas).toHaveLength(2);
  });

  it("solo borra con el nombre del club y no toca las demás", async () => {
    await expect(partidas.borrarPartida("original", "otro nombre")).rejects.toThrow("Real Pisuerga");
    expect(await nombreAbierto()).toBeTruthy();
    await partidas.cargarPartida("original");
    await partidas.borrarPartida("original", " real pisuerga ");
    const { partidas: lista, ultima } = await partidas.listarPartidas();
    expect(lista.map((p) => p.resumen?.club)).toEqual(["Atlético Esgueva"]);
    expect(ultima?.resumen?.club).toBe("Atlético Esgueva");
    expect(await nombreAbierto()).toBe("Atlético Esgueva");
    expect(fs.existsSync(path.join(datos, "PG_VERSION"))).toBe(false);
  }, 60_000);

  it("rechaza identificadores que no son suyos", async () => {
    await expect(partidas.cargarPartida("../otra")).rejects.toThrow("ya no está");
    expect(() => indice.carpetaDe("../otra")).toThrow();
  });

  it("guarda opciones y las borra junto con todas las partidas", async () => {
    partidas.guardarOpciones({ tema: "oscuro", velocidadDirecto: "rapida" });
    expect(indice.leerOpciones().tema).toBe("oscuro");
    await expect(partidas.borrarTodo("sí")).rejects.toThrow("BORRAR TODO");
    expect(await partidas.borrarTodo("borrar todo")).toBe(1);
    expect((await partidas.listarPartidas()).partidas).toHaveLength(0);
    expect(indice.leerOpciones().tema).toBe("sistema");
    // Y se puede volver a empezar.
    await partidas.nuevaPartida(club("CD Renacer", "REN"), 3);
    expect(await nombreAbierto()).toBe("CD Renacer");
  }, 60_000);
});
