import { describe, expect, it } from "vitest";
import { crearRng } from "@/motor";
import { ambienteVestuario, IGNORAR, resolverDecision, sortearDecision, textoAmbiente, type JugadorVestuario } from "./vestuario";

function jugador(i: number, extra: Partial<JugadorVestuario> = {}): JugadorVestuario {
  return { id: `j${i}`, nombre: "Nombre", apellido: `Apellido${i}`, personalidad: "normal", moral: 50, media: 5 + (i % 5) / 2, salario: 40_000, lesionado: false, ...extra };
}

describe("vestuario", () => {
  const plantilla = Array.from({ length: 18 }, (_, i) => jugador(i));

  it("el ambiente sigue a la moral de los mejores", () => {
    expect(ambienteVestuario(plantilla)).toBe(50);
    expect(ambienteVestuario(plantilla.map((j) => ({ ...j, moral: 80 })))).toBeGreaterThanOrEqual(80);
    expect(textoAmbiente(20)).toBe("Vestuario roto");
  });

  it("sin motivos no hay decisión, y con un suplente quejoso sí", () => {
    const ctx = { racha: ["G", "G", "E"], pendientes: [], implicados: [] };
    expect(sortearDecision(crearRng(1), plantilla, ctx)).toBeNull();
    const quejoso = [...plantilla.slice(1), jugador(0, { moral: 30 })];
    const d = sortearDecision(crearRng(1), quejoso, ctx);
    expect(d?.tipo).toBe("suplente_descontento");
    expect(d?.opciones.length).toBeGreaterThanOrEqual(2);
  });

  it("tres jornadas sin ganar abren la cena de equipo", () => {
    const d = sortearDecision(crearRng(3), plantilla, { racha: ["P", "E", "P"], pendientes: [], implicados: [] });
    expect(d?.tipo).toBe("cena_equipo");
  });

  it("el derbi siempre abre una decisión y la prensa mueve popularidad y confianza", () => {
    const ctx = { racha: ["G", "G", "G"], pendientes: [], implicados: [], proximo: { nombre: "Club Rival", derbi: true } };
    const d = sortearDecision(crearRng(5), plantilla, ctx);
    expect(d?.tipo).toBe("derbi_previa");
    expect(resolverDecision("derbi_previa", "encender", null, null, []).popularidad).toBe(3);
    const prensa = resolverDecision("prensa_previa", "pinchar", null, null, []);
    expect(prensa.confianza).toBe(-2);
    expect(prensa.popularidad).toBe(2);
    expect(resolverDecision("prensa_previa", IGNORAR, null, null, []).popularidad).toBe(-1);
  });

  it("las consecuencias son las anunciadas", () => {
    const p = jugador(1, { personalidad: "ambicioso" });
    expect(resolverDecision("peticion_subida", "subir", p, null, []).subidaSalario?.porcentaje).toBe(15);
    expect(resolverDecision("peticion_subida", IGNORAR, p, null, []).moral[0].delta).toBe(-18);
    const cena = resolverDecision("cena_equipo", "cena", null, null, []);
    expect(cena.dinero).toBeLessThan(0);
    expect(cena.moralPlantilla).toBeGreaterThan(0);
    expect(resolverDecision("roce", "multar", p, jugador(2), []).dinero).toBeGreaterThan(0);
  });
});
