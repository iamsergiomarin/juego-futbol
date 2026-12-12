import { describe, expect, it } from "vitest";
import { esDerbi, rivalDe } from "./rivalidad";

describe("rivalidad", () => {
  const ids = ["d", "a", "c", "b", "e", "f"];
  it("el rival es simétrico y único dentro del grupo", () => {
    for (const id of ids) {
      const r = rivalDe(ids, id)!;
      expect(r).not.toBe(id);
      expect(rivalDe(ids, r)).toBe(id);
    }
    expect(esDerbi(ids, "a", "b")).toBe(true);
    expect(esDerbi(ids, "a", "c")).toBe(false);
  });
  it("un club sin pareja o ajeno no tiene rival", () => {
    expect(rivalDe(["a", "b", "c"], "c")).toBeNull();
    expect(rivalDe(ids, "z")).toBeNull();
  });
});
