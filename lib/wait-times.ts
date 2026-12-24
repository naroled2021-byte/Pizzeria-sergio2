import { CHICKEN_PROMO_NAME, DRINKS_CATEGORY } from "@/lib/chicken-promo";

export const GRILL_CATEGORY = "Parrilla";

/** Demoras de Autoservicio en minutos: son independientes, y en 0 no se muestran. */
export type WaitTimes = { pizzeria: number; grill: number };
export type WaitLine = { label: string; minutes: number };

/** La demora que se muestra en cada sección de la carta. Promociones puede tener de las dos. */
export function categoryWait(categoryName: string, waits: WaitTimes): number {
  if (categoryName === GRILL_CATEGORY) return waits.grill;
  return categoryName === "Pizzas" || categoryName === "Empanadas" ? waits.pizzeria : 0;
}

/** Las demoras que corresponden a estos productos: pizzería, parrilla o las dos. Las bebidas no llevan. */
export function waitLines(products: { name: string; categoryName: string }[], waits: WaitTimes): WaitLine[] {
  const prepared = products.filter((p) => p.categoryName !== DRINKS_CATEGORY);
  const isGrill = (p: (typeof products)[number]) => p.categoryName === GRILL_CATEGORY || p.name === CHICKEN_PROMO_NAME;
  return [
    { label: "Demora de pizzería", minutes: prepared.some((p) => !isGrill(p)) ? waits.pizzeria : 0 },
    { label: "Demora de parrilla", minutes: prepared.some(isGrill) ? waits.grill : 0 },
  ].filter((line) => line.minutes > 0);
}
