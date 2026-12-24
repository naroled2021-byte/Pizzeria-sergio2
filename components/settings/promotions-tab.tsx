"use client";

import { useState, useTransition } from "react";
import { Plus, Pencil } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { setPromotionsEnabled, togglePromotionActive } from "@/lib/actions/promotion-actions";
import { PromotionFormDialog } from "@/components/settings/promotion-form-dialog";
import { PROMOTION_TYPE_LABEL, appliesToday, isCombo, promotionMissing, promotionSummary } from "@/lib/promotions";
import type { PromotionProductOption, PromotionRow } from "@/components/settings/types";

function PromotionStatus({
  promotion,
  products,
  enabled,
}: {
  promotion: PromotionRow;
  products: PromotionProductOption[];
  enabled: boolean;
}) {
  const missing = promotionMissing(promotion);
  const names = products.filter((p) => promotion.productIds.includes(p.id)).map((p) => (isCombo(promotion) && p.description) || p.name);
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1.5">
      <Badge variant="outline" className="text-[10px]">
        {PROMOTION_TYPE_LABEL[promotion.type] ?? promotion.type}
      </Badge>
      {missing ? (
        <span className="text-xs font-medium text-amber-700">No aparece: {missing}</span>
      ) : (
        <>
          {enabled && appliesToday(promotion) ? (
            <Badge className="border-none bg-emerald-600 text-[10px] text-white">Se ve en Autoservicio</Badge>
          ) : (
            <Badge variant="secondary" className="text-[10px]">
              {enabled && promotion.active ? "Hoy no se ve" : "No se ve"}
            </Badge>
          )}
          <span className="text-xs text-muted-foreground">{promotionSummary(promotion, names)}</span>
        </>
      )}
    </div>
  );
}

export function PromotionsTab({
  promotions,
  products,
  enabled,
}: {
  promotions: PromotionRow[];
  products: PromotionProductOption[];
  enabled: boolean;
}) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<PromotionRow | null>(null);
  const [isPending, startTransition] = useTransition();

  function openCreate() {
    setEditing(null);
    setDialogOpen(true);
  }
  function openEdit(promotion: PromotionRow) {
    setEditing(promotion);
    setDialogOpen(true);
  }

  function handleToggleAll(next: boolean) {
    startTransition(async () => {
      const res = await setPromotionsEnabled(next);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(next ? "Las promos se ven en Autoservicio" : "Las promos ya no se ven en Autoservicio");
    });
  }

  function handleToggle(promotion: PromotionRow) {
    startTransition(async () => {
      const res = await togglePromotionActive(promotion.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(res.data.active ? `${promotion.name} activada` : `${promotion.name} desactivada`);
    });
  }

  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <div className="flex items-center justify-between gap-3 rounded-2xl border bg-card px-4 py-3">
        <div>
          <p className="text-sm font-semibold">Mostrar &quot;Promos de hoy&quot; en Autoservicio</p>
          <p className="text-xs text-muted-foreground">
            {enabled
              ? "Activado: arriba de la carta aparecen las promociones prendidas que valen hoy."
              : "Desactivado: la carta no muestra ninguna promoción ni hace descuentos."}
          </p>
        </div>
        <Switch
          checked={enabled}
          onCheckedChange={handleToggleAll}
          disabled={isPending}
          aria-label="Mostrar Promos de hoy en Autoservicio"
        />
      </div>
      <p className="rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
        Los 2x1, 3x2 y porcentajes descuentan solos en Autoservicio. Si un pedido entra en varias, se aplica una sola:
        la que más le conviene al cliente. Los combos se destacan con su precio: se cargan en Productos, en la categoría
        Promociones, y acá elegís cuáles aparecen arriba.
      </p>
      <div className="flex justify-end">
        <Button size="sm" onClick={openCreate}>
          <Plus className="size-4" />
          Nueva promoción
        </Button>
      </div>

      {promotions.length === 0 ? (
        <div className="rounded-2xl border border-dashed py-10 text-center text-sm text-muted-foreground">
          Todavía no hay promociones configuradas.
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {promotions.map((p) => (
            <div key={p.id} className="flex items-center justify-between gap-2 rounded-2xl border bg-card px-4 py-3">
              <div className="flex items-center gap-3">
                <Switch
                  checked={p.active}
                  onCheckedChange={() => handleToggle(p)}
                  disabled={isPending}
                  aria-label={`Mostrar ${p.name}`}
                />
                <div>
                  <p className="text-sm font-medium">{p.name}</p>
                  <PromotionStatus promotion={p} products={products} enabled={enabled} />
                </div>
              </div>
              <Button variant="ghost" size="icon-sm" onClick={() => openEdit(p)} aria-label="Editar promoción">
                <Pencil className="size-4" />
              </Button>
            </div>
          ))}
        </div>
      )}

      <PromotionFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        promotion={editing}
        products={products}
        onSaved={() => {}}
      />
    </div>
  );
}
