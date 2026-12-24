import { PROMOTION_TYPE } from "@/lib/constants";
import { dateKeyAR } from "@/lib/date-ar";

// Promociones de Configuración que se ven en "Promos de hoy" de Autoservicio. Los 2x1, 3x2 y porcentajes
// descuentan solos; los combos ("3 Mozzarellas") son productos de la categoría Promociones, con su propio
// precio, y acá solo se destacan.
export const COMBOS_CATEGORY = "Promociones";

/** Botón general de Configuración: apagado (o sin configurar), la carta no muestra ni descuenta promociones. */
export const PROMOTIONS_ENABLED_KEY = "autoservicio.promotionsEnabled";

export const PROMOTION_TYPE_LABEL: Record<string, string> = {
  [PROMOTION_TYPE.TWO_FOR_ONE]: "2x1",
  [PROMOTION_TYPE.THREE_FOR_TWO]: "3x2",
  [PROMOTION_TYPE.PERCENTAGE_DISCOUNT]: "Descuento %",
  [PROMOTION_TYPE.QUANTITY_DISCOUNT]: "Descuento por cantidad",
  [PROMOTION_TYPE.COMBO]: "Combo",
  [PROMOTION_TYPE.TIME_OF_DAY]: "Por horario",
  [PROMOTION_TYPE.DAY_OF_WEEK]: "Por día",
  [PROMOTION_TYPE.LOYALTY]: "Fidelización",
};

/** Los tipos que el sistema sabe mostrar en Autoservicio. */
export const WORKING_PROMOTION_TYPES: string[] = [
  PROMOTION_TYPE.TWO_FOR_ONE,
  PROMOTION_TYPE.THREE_FOR_TWO,
  PROMOTION_TYPE.PERCENTAGE_DISCOUNT,
  PROMOTION_TYPE.COMBO,
];

export function isCombo(rule: { type: string }): boolean {
  return rule.type === PROMOTION_TYPE.COMBO;
}

const GROUP_SIZE: Record<string, number> = {
  [PROMOTION_TYPE.TWO_FOR_ONE]: 2,
  [PROMOTION_TYPE.THREE_FOR_TWO]: 3,
};

export const WEEK_DAYS = [
  { key: "MON", label: "Lun" },
  { key: "TUE", label: "Mar" },
  { key: "WED", label: "Mié" },
  { key: "THU", label: "Jue" },
  { key: "FRI", label: "Vie" },
  { key: "SAT", label: "Sáb" },
  { key: "SUN", label: "Dom" },
];

export type PromotionRule = {
  name: string;
  type: string;
  /** Porcentaje, en los descuentos por porcentaje. */
  value: number | null;
  /** En los descuentos por porcentaje, la compra mínima en pesos (0 = cualquier compra). */
  minQuantity: number | null;
  daysOfWeek: string | null;
  startDate: string | null;
  endDate: string | null;
  active: boolean;
  /** En 2x1 y 3x2, los productos que entran. En porcentaje, vacío = todo el pedido. */
  productIds: string[];
};

export type PromotionLine = { productId: string; unitPrice: number; quantity: number; isHalf: boolean };

export function parseDays(daysOfWeek: string | null): string[] {
  const days = (daysOfWeek ?? "").split(",").map((d) => d.trim());
  return WEEK_DAYS.map((d) => d.key).filter((key) => days.includes(key));
}

/** Qué le falta para poder aparecer, o null si está completa. */
export function promotionMissing(rule: PromotionRule): string | null {
  if (!WORKING_PROMOTION_TYPES.includes(rule.type)) return "este tipo no se puede mostrar";
  if (isCombo(rule)) return rule.productIds.length > 0 ? null : "falta elegir el combo";
  if (GROUP_SIZE[rule.type]) return rule.productIds.length > 0 ? null : "falta elegir los productos";
  if (!rule.value || rule.value > 100) return "falta el porcentaje";
  return rule.minQuantity === null ? "falta la compra mínima" : null;
}

export function appliesToday(rule: PromotionRule, now: Date = new Date()): boolean {
  const today = dateKeyAR(now);
  const day = WEEK_DAYS[(new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7].key;
  const days = parseDays(rule.daysOfWeek);
  return (
    rule.active &&
    promotionMissing(rule) === null &&
    (days.length === 0 || days.includes(day)) &&
    (!rule.startDate || rule.startDate.slice(0, 10) <= today) &&
    (!rule.endDate || rule.endDate.slice(0, 10) >= today)
  );
}

function discountOf(rule: PromotionRule, lines: PromotionLine[]): number {
  if (isCombo(rule)) return 0; // ya tiene su precio
  const size = GROUP_SIZE[rule.type];
  if (size) {
    // De cada grupo, de mayor a menor precio, el más barato es gratis. La mitad y mitad no entra.
    const prices = lines
      .filter((l) => !l.isHalf && rule.productIds.includes(l.productId))
      .flatMap((l) => Array<number>(l.quantity).fill(l.unitPrice))
      .sort((a, b) => b - a);
    return prices.reduce((sum, price, i) => ((i + 1) % size === 0 ? sum + price : sum), 0);
  }
  const amount = (list: PromotionLine[]) => list.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0);
  if (amount(lines) < (rule.minQuantity ?? 0)) return 0;
  const included = rule.productIds.length > 0 ? lines.filter((l) => rule.productIds.includes(l.productId)) : lines;
  return Math.round((amount(included) * (rule.value ?? 0)) / 100);
}

export type AppliedPromotion = { name: string; discount: number };

/** La promoción que más le conviene al cliente: no se suman entre sí. */
export function bestPromotion(rules: PromotionRule[], lines: PromotionLine[]): AppliedPromotion | null {
  let best: AppliedPromotion | null = null;
  for (const rule of rules) {
    const discount = discountOf(rule, lines);
    if (discount > (best?.discount ?? 0)) best = { name: rule.name, discount };
  }
  return best;
}

/** "2x1 en Mozzarella · Mié" o "10% de descuento, en compras desde $10.000 · todos los días". */
export function promotionSummary(rule: PromotionRule, productNames: string[]): string {
  const days = parseDays(rule.daysOfWeek).map((key) => WEEK_DAYS.find((d) => d.key === key)!.label);
  const products = productNames.length > 0 ? ` en ${productNames.join(", ")}` : "";
  const minimum = rule.minQuantity ? `, en compras desde $${rule.minQuantity.toLocaleString("es-AR")}` : "";
  const what = isCombo(rule)
    ? productNames.join(", ")
    : GROUP_SIZE[rule.type]
    ? `${PROMOTION_TYPE_LABEL[rule.type]}${products}`
    : `${rule.value}% de descuento${products}${minimum}`;
  return `${what} · ${days.length > 0 ? days.join(", ") : "todos los días"}`;
}
