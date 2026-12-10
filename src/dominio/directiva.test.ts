import { describe, expect, it } from "vitest";
import { confianzaTras, objetivoPorFuerza, situacion, veredicto } from "./directiva";

describe("directiva", () => {
  it("el objetivo se ajusta a la fuerza del club frente a su grupo", () => {
    expect(objetivoPorFuerza(1, 20)).toBe(2);
    expect(objetivoPorFuerza(5, 20)).toBe(4);
    expect(objetivoPorFuerza(10, 20)).toBe(8);
    expect(objetivoPorFuerza(20, 20)).toBe(16);
  });

  it("el veredicto distingue superado, cumplido y fallado", () => {
    expect(veredicto(2, 8)).toBe("superado");
    expect(veredicto(5, 8)).toBe("superado");
    expect(veredicto(6, 8)).toBe("cumplido");
    expect(veredicto(8, 8)).toBe("cumplido");
    expect(veredicto(9, 8)).toBe("fallado");
    expect(veredicto(1, 2)).toBe("superado");
  });

  it("la confianza sube o baja y se queda entre 0 y 100", () => {
    expect(confianzaTras(60, "cumplido")).toBe(68);
    expect(confianzaTras(95, "superado")).toBe(100);
    expect(confianzaTras(10, "fallado")).toBe(0);
  });

  it("la situación en curso compara con el límite", () => {
    expect(situacion(5, 8)).toBe("dentro");
    expect(situacion(8, 8)).toBe("al_limite");
    expect(situacion(12, 8)).toBe("fuera");
  });
});
