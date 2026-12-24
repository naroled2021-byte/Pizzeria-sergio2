"use client";

import { useState } from "react";
import { Check, ChevronDown, Clock, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { currency } from "@/lib/format";
import { FlavorCounter, idsFromCounts, type FlavorCounts } from "@/components/sales/flavor-counter";
import { ProductChoiceItem } from "@/components/autoservicio/product-choice-item";
import { hasProductChoices } from "@/components/sales/product-choice-dialog";
import { dozenUnits } from "@/lib/flavor-quantities";
import { HALF_AND_HALF_CATEGORY, HALF_AND_HALF_NAME } from "@/lib/half-and-half";
import { MENU_CATEGORY_INFO } from "@/lib/business-links";
import { categoryWait, type WaitTimes } from "@/lib/wait-times";
import type { CartLine, SaleFlavor } from "@/components/sales/types";
import type { ProductRow } from "@/components/products/types";

// Tope por vez de las empanadas sueltas, solo para frenar un toque de más.
const MAX_UNITS = 99;

export type MenuCategory = { name: string; products: ProductRow[] };

export function MenuAccordion({
  categories,
  flavors,
  drinks,
  waits,
  quantities,
  onAdd,
  onAddUnits,
  onAddHalfAndHalf,
  onAddChoiceLine,
}: {
  categories: MenuCategory[];
  flavors: SaleFlavor[];
  drinks: ProductRow[];
  waits: WaitTimes;
  /** Unidades de cada producto que ya están en el pedido, para marcarlas en la carta. */
  quantities: Record<string, number>;
  onAdd: (product: ProductRow, flavorIds: string[]) => void;
  /** Productos por unidad (empanadas sueltas): cuántas de cada gusto. */
  onAddUnits: (product: ProductRow, counts: FlavorCounts) => void;
  onAddHalfAndHalf: (first: ProductRow, second: ProductRow) => void;
  onAddChoiceLine: (line: CartLine) => void;
}) {
  const [openCategory, setOpenCategory] = useState<string | null>(categories[0]?.name ?? null);

  if (categories.length === 0) {
    return (
      <p className="rounded-3xl border border-dashed py-16 text-center text-sm text-muted-foreground">
        Todavía no hay productos en la carta.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {categories.map((category) => {
        const open = openCategory === category.name;
        const info = MENU_CATEGORY_INFO[category.name];
        const wait = categoryWait(category.name, waits);
        return (
          <section key={category.name} className="overflow-hidden rounded-3xl shadow-lg shadow-black/30">
            <button
              type="button"
              onClick={() => setOpenCategory(open ? null : category.name)}
              aria-expanded={open}
              className="flex w-full items-center gap-3 bg-primary bg-[linear-gradient(135deg,rgba(255,255,255,0.1),rgba(0,0,0,0.2))] px-5 py-4 text-left text-white"
            >
              {info && <span className="text-3xl leading-none">{info.emoji}</span>}
              <div className="min-w-0 flex-1">
                <h2 className="text-xl font-bold leading-tight">{category.name}</h2>
                {info && <p className="text-sm text-white/85">{info.subtitle}</p>}
                {wait > 0 && (
                  <p className="mt-1 flex w-fit items-center gap-1.5 rounded-full bg-black/25 px-2.5 py-0.5 text-sm font-semibold">
                    <Clock className="size-3.5" />
                    Demora: {wait} min
                  </p>
                )}
              </div>
              <ChevronDown className={cn("size-6 shrink-0 transition-transform", open && "rotate-180")} />
            </button>

            {open && (
              <ul className="divide-y divide-border bg-card">
                {category.products.map((product) =>
                  hasProductChoices(product) ? (
                    <ProductChoiceItem
                      key={product.id}
                      product={product}
                      drinks={drinks}
                      quantity={quantities[product.id] ?? 0}
                      onAdd={onAddChoiceLine}
                    />
                  ) : (
                    <MenuItem
                      key={product.id}
                      product={product}
                      flavors={flavors}
                      quantity={quantities[product.id] ?? 0}
                      onAdd={onAdd}
                      onAddUnits={onAddUnits}
                    />
                  )
                )}
                {category.name === HALF_AND_HALF_CATEGORY && category.products.length >= 2 && (
                  <HalfAndHalfItem
                    pizzas={category.products}
                    quantity={quantities[HALF_AND_HALF_NAME] ?? 0}
                    onAdd={onAddHalfAndHalf}
                  />
                )}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

function HalfAndHalfItem({
  pizzas,
  quantity,
  onAdd,
}: {
  pizzas: ProductRow[];
  quantity: number;
  onAdd: (first: ProductRow, second: ProductRow) => void;
}) {
  const [picking, setPicking] = useState(false);
  const [selected, setSelected] = useState<ProductRow[]>([]);
  const price = selected.length === 2 ? Math.max(selected[0].price, selected[1].price) : null;

  function togglePizza(pizza: ProductRow) {
    setSelected((prev) =>
      prev.some((p) => p.id === pizza.id) ? prev.filter((p) => p.id !== pizza.id) : prev.length >= 2 ? prev : [...prev, pizza]
    );
  }

  function confirm() {
    onAdd(selected[0], selected[1]);
    setSelected([]);
    setPicking(false);
  }

  return (
    <li className="px-4 py-3">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-medium leading-tight">{HALF_AND_HALF_NAME}</p>
          <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
            Elegí 2 sabores. Pagás el precio del más caro.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setPicking((p) => !p)}
          aria-label={`Agregar ${HALF_AND_HALF_NAME}`}
          className={cn(
            "relative flex size-11 shrink-0 items-center justify-center rounded-full text-white transition-colors",
            picking ? "bg-white/15" : "bg-primary hover:brightness-110"
          )}
        >
          <Plus className={cn("size-5 transition-transform", picking && "rotate-45")} />
          {quantity > 0 && (
            <span className="absolute -top-1 -right-1 flex size-5 items-center justify-center rounded-full bg-white text-[11px] font-bold text-black">
              {quantity}
            </span>
          )}
        </button>
      </div>

      {picking && (
        <div className="mt-3 rounded-2xl bg-muted p-3">
          <p className="mb-2 text-xs text-muted-foreground">Elegí 2 sabores ({selected.length}/2).</p>
          <div className="flex flex-wrap gap-2">
            {pizzas.map((pizza) => {
              const isSelected = selected.some((p) => p.id === pizza.id);
              return (
                <button
                  key={pizza.id}
                  type="button"
                  onClick={() => togglePizza(pizza)}
                  className={cn(
                    "flex items-center gap-1 rounded-full border px-3 py-1.5 text-sm transition-colors",
                    isSelected ? "border-primary bg-primary text-white" : "border-border hover:border-primary"
                  )}
                >
                  {isSelected && <Check className="size-3.5" />}
                  {pizza.name} · {currency.format(pizza.price)}
                </button>
              );
            })}
          </div>
          <Button className="mt-3 w-full" disabled={price === null} onClick={confirm}>
            Agregar al pedido{price !== null && ` · ${currency.format(price)}`}
          </Button>
        </div>
      )}
    </li>
  );
}

export function MenuItem({
  product,
  flavors,
  quantity,
  onAdd,
  onAddUnits,
}: {
  product: ProductRow;
  flavors: SaleFlavor[];
  quantity: number;
  onAdd: (product: ProductRow, flavorIds: string[]) => void;
  onAddUnits: (product: ProductRow, counts: FlavorCounts) => void;
}) {
  const [picking, setPicking] = useState(false);
  const [counts, setCounts] = useState<FlavorCounts>({});
  const max = product.allowsFlavors ? product.maxFlavors : 0;
  // Por docena hay que completar las empanadas justas; "max" sigue limitando los gustos distintos.
  const dozen = dozenUnits(product);
  // Las empanadas sueltas se cobran por unidad: se eligen todas las que se quieran, de cualquier gusto.
  const byUnit = dozen === 1 && max > 0;
  const limit = byUnit ? MAX_UNITS : (dozen ?? max);
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
  const canConfirm = dozen && !byUnit ? total === dozen : total > 0;

  function handlePlus() {
    // Los productos sin gustos se suman directo; los que llevan gustos (ej. la docena de
    // empanadas) abren primero la elección.
    if (max === 0) {
      onAdd(product, []);
      return;
    }
    setPicking((p) => !p);
  }

  function confirmFlavors() {
    if (byUnit) onAddUnits(product, counts);
    else onAdd(product, idsFromCounts(counts));
    setCounts({});
    setPicking(false);
  }

  return (
    <li className="px-4 py-3">
      <div className="flex items-center gap-3">
        {product.imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={product.imageUrl} alt="" className="size-16 shrink-0 rounded-2xl object-cover" />
        )}
        <div className="min-w-0 flex-1">
          <p className="font-medium leading-tight">{product.name}</p>
          {product.description && (
            <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{product.description}</p>
          )}
          <p className="mt-0.5 text-sm font-semibold text-[#ff5a5f]">{currency.format(product.price)}{byUnit && " c/u"}</p>
        </div>
        <button
          type="button"
          onClick={handlePlus}
          aria-label={`Agregar ${product.name}`}
          className={cn(
            "relative flex size-11 shrink-0 items-center justify-center rounded-full text-white transition-colors",
            picking ? "bg-white/15" : "bg-primary hover:brightness-110"
          )}
        >
          <Plus className={cn("size-5 transition-transform", picking && "rotate-45")} />
          {quantity > 0 && (
            <span className="absolute -top-1 -right-1 flex size-5 items-center justify-center rounded-full bg-white text-[11px] font-bold text-black">
              {quantity}
            </span>
          )}
        </button>
      </div>

      {picking && (
        <div className="mt-3 rounded-2xl bg-muted p-3">
          <p className="mb-2 text-xs text-muted-foreground">
            {byUnit
              ? `Elegí cuántas querés de cada gusto. Llevás ${total}.`
              : `${dozen ? `Elegí ${dozen} empanadas` : `Elegí hasta ${limit} gusto${limit > 1 ? "s" : ""}`} (${total}/${limit}).`}
            {dozen && !byUnit && flavors.length > max && ` Hasta ${max} gustos distintos.`}
          </p>
          <FlavorCounter flavors={flavors} counts={counts} onChange={setCounts} limit={limit} maxDistinct={byUnit ? flavors.length : max} />
          <Button className="mt-3 w-full" disabled={!canConfirm} onClick={confirmFlavors}>
            Agregar al pedido · {currency.format(product.price * (byUnit ? Math.max(total, 1) : 1))}
          </Button>
        </div>
      )}
    </li>
  );
}
