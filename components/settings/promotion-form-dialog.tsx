"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createPromotion, updatePromotion } from "@/lib/actions/promotion-actions";
import { PROMOTION_TYPE } from "@/lib/constants";
import { currency } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  COMBOS_CATEGORY,
  PROMOTION_TYPE_LABEL,
  WEEK_DAYS,
  WORKING_PROMOTION_TYPES,
  isCombo,
  parseDays,
} from "@/lib/promotions";
import type { PromotionProductOption, PromotionRow } from "@/components/settings/types";

type FormState = {
  name: string;
  type: string;
  value: string;
  minQuantity: string;
  days: string[];
  productIds: string[];
  startDate: string;
  endDate: string;
  active: boolean;
};

function initialFormState(promotion: PromotionRow | null): FormState {
  if (promotion) {
    return {
      name: promotion.name,
      type: promotion.type,
      value: promotion.value != null ? String(promotion.value) : "",
      minQuantity: promotion.minQuantity != null ? String(promotion.minQuantity) : "",
      days: parseDays(promotion.daysOfWeek),
      productIds: promotion.productIds,
      startDate: promotion.startDate ? promotion.startDate.slice(0, 10) : "",
      endDate: promotion.endDate ? promotion.endDate.slice(0, 10) : "",
      active: promotion.active,
    };
  }
  return {
    name: "",
    type: PROMOTION_TYPE.PERCENTAGE_DISCOUNT,
    value: "",
    minQuantity: "",
    days: [],
    productIds: [],
    startDate: "",
    endDate: "",
    active: true,
  };
}

export function PromotionFormDialog({
  open,
  onOpenChange,
  promotion,
  products,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  promotion: PromotionRow | null;
  products: PromotionProductOption[];
  onSaved: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-md">
        {open && (
          <PromotionForm
            key={promotion?.id ?? "create"}
            promotion={promotion}
            products={products}
            onOpenChange={onOpenChange}
            onSaved={onSaved}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function toggled(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((x) => x !== value) : [...list, value];
}

function Chip({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
        selected ? "border-primary bg-primary text-white" : "hover:border-primary"
      )}
    >
      {children}
    </button>
  );
}

function PromotionForm({
  promotion,
  products,
  onOpenChange,
  onSaved,
}: {
  promotion: PromotionRow | null;
  products: PromotionProductOption[];
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const router = useRouter();
  const [form, setForm] = useState<FormState>(() => initialFormState(promotion));
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const isPercentage = form.type === PROMOTION_TYPE.PERCENTAGE_DISCOUNT;
  const combo = isCombo(form);
  const options = combo ? products.filter((p) => p.category.name === COMBOS_CATEGORY) : products;
  // Lo elegido que no está en la lista (desactivado, o de otro tipo de promoción) se saca al guardar.
  const productIds = form.productIds.filter((id) => options.some((p) => p.id === id));

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!isPercentage && productIds.length === 0) {
      setError(combo ? "Elegí el combo" : "Elegí al menos un producto");
      return;
    }

    const payload = {
      name: form.name,
      type: form.type,
      value: isPercentage ? Number(form.value) : undefined,
      minQuantity: isPercentage ? Number(form.minQuantity || 0) : undefined,
      daysOfWeek: form.days.join(","),
      productIds,
      startDate: form.startDate,
      endDate: form.endDate,
      active: form.active,
    };

    startTransition(async () => {
      const res = promotion ? await updatePromotion(promotion.id, payload) : await createPromotion(payload);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.success(promotion ? "Promoción actualizada" : "Promoción creada");
      onOpenChange(false);
      onSaved();
      router.refresh();
    });
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{promotion ? "Editar promoción" : "Nueva promoción"}</DialogTitle>
        <DialogDescription>
          {combo
            ? "Aparece arriba en Autoservicio, con su precio y el botón para pedirlo."
            : "Descuenta sola en Autoservicio. En Ventas y Mostrador se sigue aplicando a mano."}
        </DialogDescription>
      </DialogHeader>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="name">Nombre</Label>
          <Input id="name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required autoFocus />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label>Tipo</Label>
          <Select value={form.type} onValueChange={(v) => setForm((f) => ({ ...f, type: v ?? f.type }))}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Tipo">{(value: string) => PROMOTION_TYPE_LABEL[value] ?? value}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {WORKING_PROMOTION_TYPES.map((t) => (
                <SelectItem key={t} value={t}>
                  {PROMOTION_TYPE_LABEL[t]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {isPercentage && (
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="value">Descuento (%)</Label>
              <Input
                id="value"
                type="number"
                min="1"
                max="100"
                step="1"
                required
                placeholder="Ej: 10"
                value={form.value}
                onChange={(e) => setForm((f) => ({ ...f, value: e.target.value }))}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="minQuantity">Compra mínima ($)</Label>
              <Input
                id="minQuantity"
                type="number"
                min="0"
                step="1"
                placeholder="0 = cualquiera"
                value={form.minQuantity}
                onChange={(e) => setForm((f) => ({ ...f, minQuantity: e.target.value }))}
              />
            </div>
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <Label>
            {combo ? "¿Qué combo?" : isPercentage ? "Productos (sin elegir = todo el pedido)" : "Productos que entran"}
          </Label>
          <div className="flex max-h-44 flex-wrap gap-1.5 overflow-y-auto rounded-lg border p-2">
            {options.length === 0 && (
              <p className="text-xs text-muted-foreground">
                No hay combos cargados. Cargalos en Productos, en la categoría Promociones.
              </p>
            )}
            {options.map((p) => (
              <Chip
                key={p.id}
                selected={form.productIds.includes(p.id)}
                onClick={() => setForm((f) => ({ ...f, productIds: toggled(f.productIds, p.id) }))}
              >
                {(combo && p.description) || p.name} · {currency.format(p.price)}
              </Chip>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label>Días (sin elegir = todos)</Label>
          <div className="flex flex-wrap gap-1.5">
            {WEEK_DAYS.map((d) => (
              <Chip
                key={d.key}
                selected={form.days.includes(d.key)}
                onClick={() => setForm((f) => ({ ...f, days: toggled(f.days, d.key) }))}
              >
                {d.label}
              </Chip>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="startDate">Desde</Label>
            <Input
              id="startDate"
              type="date"
              value={form.startDate}
              onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="endDate">Hasta</Label>
            <Input
              id="endDate"
              type="date"
              value={form.endDate}
              onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))}
            />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-lg border px-3 py-2">
          <Label htmlFor="active">Activa</Label>
          <Switch id="active" checked={form.active} onCheckedChange={(checked) => setForm((f) => ({ ...f, active: checked }))} />
        </div>

        {error && <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}

        <DialogFooter>
          <Button type="submit" disabled={isPending}>
            {isPending && <Loader2 className="size-4 animate-spin" />}
            {promotion ? "Guardar cambios" : "Crear promoción"}
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}
