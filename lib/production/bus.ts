import "server-only";

// Aviso instantáneo a las TV. Solo dice "algo cambió": los datos siempre se leen de la base, así
// que si un aviso se pierde la TV igual se pone al día con su consulta periódica.

export type ProductionMessage = { type: string; orderId?: string };
type Listener = (message: ProductionMessage) => void;

// En globalThis porque Next puede cargar este módulo más de una vez en el mismo proceso.
const globalForBus = globalThis as unknown as { productionListeners?: Set<Listener> };
const listeners = (globalForBus.productionListeners ??= new Set<Listener>());

export function subscribeProduction(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function publishProduction(message: ProductionMessage) {
  for (const listener of [...listeners]) {
    try {
      listener(message);
    } catch {
      listeners.delete(listener);
    }
  }
}
