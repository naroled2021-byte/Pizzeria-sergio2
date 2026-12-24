import type { Prisma } from "@prisma/client";
import { itemDetailNames } from "@/lib/comanda-text";
import { ORDER_STATUS } from "@/lib/constants";
import { itemDisplayName } from "@/lib/half-and-half";

// Reglas puras de los sectores: a dónde va cada producto, qué cambió en un pedido y en qué anda.

export const SECTOR_STATUS = {
  PENDING: "PENDING",
  IN_PROGRESS: "IN_PROGRESS",
  DONE: "DONE",
  CANCELLED: "CANCELLED",
} as const;

export const SECTOR_STATUS_LABEL: Record<string, string> = {
  PENDING: "Pendiente",
  IN_PROGRESS: "En preparación",
  DONE: "Terminado",
  CANCELLED: "Cancelado",
};

/** Armado en Expedición. */
export const DISPATCH_STATUS = {
  PENDING: "PENDING",
  ASSEMBLING: "ASSEMBLING",
  READY: "READY",
  DELIVERED: "DELIVERED",
} as const;

export const DISPATCH_NAME = "Expedición";

export type SectorLine = { key: string; name: string; quantity: number; detail: string[] };

type OrderItemData = {
  id: string;
  quantity: number;
  notes: string | null;
  format: string | null;
  product: { id: string; name: string; description: string | null; categoryId: string };
  flavors: { flavor: { name: string } }[];
};

export type Assignment = { categoryId: string | null; productId: string | null; sectorId: string | null };

/** Los sectores de un producto: los propios si tiene, y si no los de su categoría. */
export function sectorsForProduct(
  product: { id: string; categoryId: string },
  assignments: Assignment[],
  activeSectorIds: Set<string>
): string[] {
  const own = assignments.filter((a) => a.productId === product.id);
  const rows = own.length > 0 ? own : assignments.filter((a) => a.categoryId === product.categoryId);
  return [...new Set(rows.flatMap((a) => (a.sectorId && activeSectorIds.has(a.sectorId) ? [a.sectorId] : [])))];
}

export function toLine(item: OrderItemData): SectorLine {
  return {
    key: item.id,
    name: itemDisplayName(item),
    quantity: item.quantity,
    detail: itemDetailNames(item.product, item.flavors.map((f) => f.flavor.name).sort(), item.notes),
  };
}

/** Los ítems siempre en el mismo orden, para poder comparar dos fotos del pedido. */
export function toLines(items: OrderItemData[]): SectorLine[] {
  return items.map(toLine).sort((a, b) => a.key.localeCompare(b.key));
}

export function parseLines(json: Prisma.JsonValue): SectorLine[] {
  return Array.isArray(json) ? (json as unknown as SectorLine[]) : [];
}

export function parseChanges(json: Prisma.JsonValue): string[] {
  return Array.isArray(json) ? json.filter((x): x is string => typeof x === "string") : [];
}

function lineText(line: SectorLine, quantity = line.quantity): string {
  return `${quantity}x ${line.name}`;
}

// Postgres no conserva el orden de las claves de un JSON: se compara campo por campo.
export function sameLines(a: SectorLine[], b: SectorLine[]): boolean {
  const text = (lines: SectorLine[]) => JSON.stringify(lines.map((l) => [l.key, l.name, l.quantity, l.detail]));
  return text(a) === text(b);
}

/** Lo que se agregó, sacó o cambió entre dos fotos. "needsWork": hay algo nuevo para preparar. */
export function diffLines(before: SectorLine[], after: SectorLine[]): { changes: string[]; needsWork: boolean } {
  const changes: string[] = [];
  let needsWork = false;
  for (const line of after) {
    const old = before.find((l) => l.key === line.key);
    const difference = line.quantity - (old?.quantity ?? 0);
    if (difference > 0) {
      changes.push(`+ ${lineText(line, difference)}`);
      needsWork = true;
    } else if (difference < 0) {
      changes.push(`- ${lineText(line, -difference)}`);
    }
    if (old && (old.name !== line.name || old.detail.join() !== line.detail.join())) {
      changes.push(`Cambió: ${line.name}${line.detail.length > 0 ? ` (${line.detail.join(", ")})` : ""}`);
      needsWork = true;
    }
  }
  for (const line of before) {
    if (!after.some((l) => l.key === line.key)) changes.push(`- ${lineText(line)}`);
  }
  return { changes, needsWork };
}

export function allSectorsDone(sectors: { status: string }[]): boolean {
  return sectors.every((s) => s.status === SECTOR_STATUS.DONE || s.status === SECTOR_STATUS.CANCELLED);
}

/** El estado general, siempre calculado a partir de los sectores y del armado. */
export function orderStage(orderStatus: string, sectors: { status: string }[], dispatchStatus: string): string {
  if (orderStatus === ORDER_STATUS.CANCELLED) return "Cancelado";
  if (orderStatus === ORDER_STATUS.DELIVERED) return "Entregado";
  if (dispatchStatus === DISPATCH_STATUS.READY) return "Listo para entregar";
  if (dispatchStatus === DISPATCH_STATUS.ASSEMBLING) return "En armado";
  if (allSectorsDone(sectors)) return "Listo para expedición";
  const active = sectors.filter((s) => s.status !== SECTOR_STATUS.CANCELLED);
  if (active.some((s) => s.status === SECTOR_STATUS.DONE)) return "Esperando sectores";
  return active.some((s) => s.status === SECTOR_STATUS.IN_PROGRESS) ? "En preparación" : "Ingresado";
}

const GRILL = /pollo|papas|ensalada|chori|morcilla|asado|vac[ií]o|parrill|costilla|matambre|bondiola/i;
const PIZZERIA = /pizza|empanada|mo[zs]+arella|muz+arella|fugaz+eta|napolitana|jam[oó]n/i;

/** Reparto inicial, para no cargar todo a mano: después se corrige desde el panel. */
export function suggestSector(product: { name: string; description: string | null; category: string }): ("pizzeria" | "grill")[] {
  if (/bebida/i.test(product.category)) return [];
  if (/^(pizzas?|empanadas?)$/i.test(product.category)) return ["pizzeria"];
  if (/parrill/i.test(product.category)) return ["grill"];
  const text = `${product.name} ${product.description ?? ""}`;
  // "Empanadas de pollo" o "pizza con jamón" no van a la parrilla.
  const isPizzeria = PIZZERIA.test(text);
  const isGrill = GRILL.test(text.replace(/empanadas? de (pollo|asado|vac[ií]o)/gi, ""));
  return [...(isPizzeria ? (["pizzeria"] as const) : []), ...(isGrill ? (["grill"] as const) : [])];
}
