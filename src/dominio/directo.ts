import { SimuladorPartido, type EquipoPartido, type Lado, type Orden } from "@/motor";

/** Una orden del mánager y el minuto exacto en que la dio. */
export interface OrdenRegistrada {
  minuto: number;
  lado: Lado;
  orden: Orden;
}

/**
 * Reconstruye el partido desde el principio con la misma semilla y las órdenes dadas en su momento.
 * Como el motor es determinista, el resultado es siempre el mismo: no hace falta guardar el estado
 * interno del simulador, solo la semilla y lo que ha ido ordenando el mánager.
 *
 * Con `pararEnGol`, se detiene en cuanto cae un gol para que el mánager pueda reaccionar.
 */
export function reproducirDirecto(
  local: EquipoPartido,
  visitante: EquipoPartido,
  semilla: number,
  ordenes: OrdenRegistrada[],
  hasta: number,
  pararEnGol = false,
  desde = 0,
): SimuladorPartido {
  const sim = new SimuladorPartido(local, visitante, semilla);
  while (sim.minuto < hasta && !sim.terminado) {
    for (const o of ordenes) if (o.minuto === sim.minuto) sim.darOrden(o.lado, o.orden);
    const eventos = sim.avanzarMinuto();
    if (pararEnGol && sim.minuto > desde && eventos.some((e) => e.tipo === "gol")) break;
  }
  return sim;
}

/** Cuántos minutos faltan hasta el descanso, el final o el destino pedido. */
export function destinoDirecto(minuto: number, destino: "minuto" | "descanso" | "final", n = 1): number {
  if (destino === "descanso") return minuto < 45 ? 45 : 90;
  if (destino === "final") return 90;
  return Math.min(90, minuto + Math.max(1, Math.round(n)));
}
