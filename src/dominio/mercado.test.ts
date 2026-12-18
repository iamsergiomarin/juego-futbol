import { describe, expect, it } from "vitest";
import { crearRng } from "@/motor";
import { crearOfertaBot, importeContra, rechazoFichaje } from "./mercado";

describe("ofertas de los bots y reticencias", () => {
  it("la oferta por un jugador en venta rondea el precio y el techo nunca baja de él", () => {
    const rng = crearRng(7);
    for (let i = 0; i < 50; i++) {
      const o = crearOfertaBot(rng, { precio: 200_000, valor: 180_000 });
      expect(o.motivo).toBe("en_venta");
      expect(o.importe).toBeGreaterThanOrEqual(170_000);
      expect(o.importe).toBeLessThanOrEqual(200_000);
      expect(o.techo).toBeGreaterThanOrEqual(200_000);
    }
  });

  it("el interés por un jugador que no está en venta paga por encima de su valor", () => {
    const o = crearOfertaBot(crearRng(3), { precio: null, valor: 100_000 });
    expect(o.motivo).toBe("interes");
    expect(o.importe).toBeGreaterThanOrEqual(115_000);
    expect(o.techo).toBeGreaterThan(o.importe);
    expect(importeContra(100_000, 20)).toBe(120_000);
  });

  it("los jugadores reacios lo son siempre igual", () => {
    const ctx = { mediaTop: 4, ambiente: 30, confianza: 20 };
    expect(rechazoFichaje({ id: "x", personalidad: "profesional", media: 3 }, ctx)).toMatch(/vestuario/);
    expect(rechazoFichaje({ id: "x", personalidad: "lider", media: 3 }, ctx)).toMatch(/directiva/);
    expect(rechazoFichaje({ id: "x", personalidad: "normal", media: 3 }, ctx)).toBeNull();
    const a = rechazoFichaje({ id: "y", personalidad: "ambicioso", media: 5 }, ctx);
    expect(rechazoFichaje({ id: "y", personalidad: "ambicioso", media: 5 }, ctx)).toBe(a);
    expect(rechazoFichaje({ id: "y", personalidad: "ambicioso", media: 3 }, ctx)).toBeNull();
  });
});
