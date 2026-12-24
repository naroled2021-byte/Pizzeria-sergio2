import "server-only";
import { db } from "@/lib/db";
import { suggestSector } from "@/lib/production/rules";

/** Carga Pizzería y Parrilla con cada producto en su lugar. Devuelve false si ya había sectores. */
export async function seedSectors(): Promise<boolean> {
  const categories = await db.category.findMany({ include: { products: true } });

  return db.$transaction(
    async (tx) => {
      if ((await tx.productionSector.count()) > 0) return false;
      const pizzeria = await tx.productionSector.create({ data: { name: "Pizzería", order: 1, targetMinutes: 20 } });
      const grill = await tx.productionSector.create({ data: { name: "Parrilla", order: 2, targetMinutes: 40 } });
      const ids = { pizzeria: pizzeria.id, grill: grill.id };
      const rows: { categoryId?: string; productId?: string; sectorId: string | null }[] = [];

      for (const category of categories) {
        const suggested = category.products.map((p) => ({
          id: p.id,
          sectors: suggestSector({ name: p.name, description: p.description, category: category.name }),
        }));
        // La categoría toma lo más repetido entre sus productos, y los distintos llevan lo suyo.
        const counts = new Map<string, number>();
        for (const s of suggested) counts.set(s.sectors.join(), (counts.get(s.sectors.join()) ?? 0) + 1);
        const fallback = suggestSector({ name: category.name, description: null, category: category.name }).join();
        const usual = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? fallback;
        const toRows = (key: string, target: { categoryId: string } | { productId: string }) =>
          key
            ? (key.split(",") as ("pizzeria" | "grill")[]).map((s) => ({ ...target, sectorId: ids[s] }))
            : [{ ...target, sectorId: null }];
        rows.push(...toRows(usual, { categoryId: category.id }));
        for (const s of suggested) if (s.sectors.join() !== usual) rows.push(...toRows(s.sectors.join(), { productId: s.id }));
      }
      await tx.sectorAssignment.createMany({ data: rows });
      return true;
    },
    { timeout: 15000 }
  );
}
