// La cantidad de cada gusto se guarda repitiendo el gusto en el ítem (3 de Pollo = 3 filas).

/** Empanadas que trae un producto según su nombre o descripción ("Empanada", "1 empanada", "3 empanadas", "1/2 Docena", "Docena y media", "2 Docenas"),
 *  o null si no se vende por cantidad. */
export function dozenUnits(product: { name: string; description: string | null }): number | null {
  const text = `${product.name} ${product.description ?? ""}`;
  if (/docena\s+y\s+media/i.test(text)) return 18;
  if (/(1\/2|media)\s*docena/i.test(text)) return 6;
  const match = text.match(/(\d+)?\s*docenas?/i);
  if (match) return Number(match[1] ?? 1) * 12;
  const units = text.match(/(\d+)\s*empanadas?/i);
  if (units) return Number(units[1]);
  return /^empanadas?$/i.test(product.name.trim()) ? 1 : null;
}

// Autoservicio vende el producto "3 empanadas" de a una, a un tercio de su precio. El ítem queda
// con este nombre en "format", para distinguirlo de los paquetes de 3 que se cargan en Ventas.
export const LOOSE_EMPANADA_NAME = "Empanada";
export const EMPANADAS_CATEGORY = "Empanadas";
const LOOSE_PACK_UNITS = 3;

type PackProduct = { name: string; description: string | null; allowsFlavors: boolean };

export function isLoosePack(product: PackProduct, categoryName: string): boolean {
  return categoryName === EMPANADAS_CATEGORY && product.allowsFlavors && dozenUnits(product) === LOOSE_PACK_UNITS;
}

export function looseUnitPrice(packPrice: number): number {
  return Math.round(packPrice / LOOSE_PACK_UNITS);
}

/** Cuánto producto es cada unidad del ítem: un tercio en las empanadas sueltas de un paquete de 3. */
export function productShare(item: { format: string | null; product: PackProduct }): number {
  const loose = item.format === LOOSE_EMPANADA_NAME && dozenUnits(item.product) === LOOSE_PACK_UNITS;
  return loose ? 1 / LOOSE_PACK_UNITS : 1;
}

/** Gustos que lleva cada unidad de un ítem ya pedido. */
export function itemFlavorLimit(item: {
  format: string | null;
  product: PackProduct & { maxFlavors: number };
}): number {
  return productShare(item) < 1 ? 1 : flavorLimit(item.product);
}

/** Cuántas unidades se reparten entre los gustos; 0 si el producto no lleva gustos. */
export function flavorLimit(product: {
  name: string;
  description: string | null;
  allowsFlavors: boolean;
  maxFlavors: number;
}): number {
  return product.allowsFlavors ? (dozenUnits(product) ?? product.maxFlavors) : 0;
}

/** ["Pollo", "Pollo", "Choclo"] -> ["2x Pollo", "Choclo"] */
export function groupFlavorNames(names: string[]): string[] {
  const counts = new Map<string, number>();
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
  return [...counts].map(([name, count]) => (count > 1 ? `${count}x ${name}` : name));
}
