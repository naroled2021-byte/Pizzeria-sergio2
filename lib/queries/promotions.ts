import { db } from "@/lib/db";
import { PROMOTIONS_ENABLED_KEY, appliesToday, type PromotionRule } from "@/lib/promotions";

/** Las promociones de Configuración que descuentan hoy en Autoservicio. */
export async function getTodayPromotions(now: Date = new Date()): Promise<PromotionRule[]> {
  const [enabled, rows] = await Promise.all([
    db.setting.findUnique({ where: { key: PROMOTIONS_ENABLED_KEY } }),
    db.promotion.findMany({
      where: { active: true },
      include: { products: true },
      orderBy: { name: "asc" },
    }),
  ]);
  if (enabled?.value !== "true") return [];
  return rows
    .map((p) => ({
      name: p.name,
      type: p.type,
      value: p.value,
      minQuantity: p.minQuantity,
      daysOfWeek: p.daysOfWeek,
      startDate: p.startDate?.toISOString() ?? null,
      endDate: p.endDate?.toISOString() ?? null,
      active: p.active,
      productIds: p.products.map((x) => x.productId),
    }))
    .filter((p) => appliesToday(p, now));
}
