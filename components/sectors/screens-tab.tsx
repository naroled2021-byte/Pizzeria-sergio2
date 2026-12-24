"use client";

import { useState } from "react";
import { KeyRound, Pencil, Plus, Unlink } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { createPairCode, saveScreen, unlinkScreen } from "@/lib/actions/sector-actions";
import { formatDateTimeAR } from "@/lib/date-ar";
import { DISPATCH_NAME } from "@/lib/production/rules";
import type { SectorRow, SectorsPageData } from "@/lib/queries/sectors";
import { useSave } from "@/components/sectors/use-save";

const DISPATCH = "dispatch";
type Form = { id?: string; name: string; sector: string; active: boolean };

export function ScreensTab({ screens, sectors }: { screens: SectorsPageData["screens"]; sectors: SectorRow[] }) {
  const { save, isPending } = useSave();
  const [form, setForm] = useState<Form | null>(null);
  const sectorName = (id: string) => (id === DISPATCH ? DISPATCH_NAME : (sectors.find((s) => s.id === id)?.name ?? id));

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <div className="rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
        <p>
          1. Creá la pantalla acá. 2. En la mini PC abrí <strong>esta misma dirección terminada en /tv</strong>. 3. Tocá el
          código de 6 números con el mouse. Queda vinculada para siempre, aunque se apague.
        </p>
        <p>Si una computadora maneja dos TV, la segunda se abre con /tv/2.</p>
      </div>
      <div className="flex justify-end">
        <Button size="sm" onClick={() => setForm({ name: "", sector: sectors[0]?.id ?? DISPATCH, active: true })}>
          <Plus className="size-4" />
          Nueva pantalla
        </Button>
      </div>

      {screens.length === 0 && (
        <p className="rounded-2xl border border-dashed py-10 text-center text-sm text-muted-foreground">Todavía no hay pantallas.</p>
      )}
      <div className="flex flex-col gap-2">
        {screens.map((s) => (
          <div key={s.id} className="flex flex-wrap items-center gap-3 rounded-2xl border bg-card px-4 py-3">
            <div className="mr-auto">
              <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                {s.name}
                <Badge variant="outline">{sectorName(s.sectorId ?? DISPATCH)}</Badge>
                {!s.active ? (
                  <Badge variant="secondary">Desactivada</Badge>
                ) : s.connected ? (
                  <Badge className="border-none bg-emerald-600 text-white">Conectada</Badge>
                ) : (
                  <Badge variant="destructive">{s.linked ? "Desconectada" : "Sin vincular"}</Badge>
                )}
              </p>
              <p className="text-xs text-muted-foreground">
                {s.lastSeenAt ? `Última señal: ${formatDateTimeAR(new Date(s.lastSeenAt))}` : "Nunca se conectó"}
                {s.ip && ` · IP ${s.ip}`}
                {s.version && ` · ${s.upToDate ? "Versión al día" : "Versión vieja: recargá la TV"}`}
              </p>
            </div>
            {s.code && (
              <p className="rounded-xl bg-primary/10 px-3 py-1 text-center">
                <span className="block text-[10px] text-muted-foreground uppercase">Código (15 min)</span>
                <span aria-label={`Código de ${s.name}`} className="text-xl font-bold tracking-widest tabular-nums">
                  {s.code}
                </span>
              </p>
            )}
            <div className="flex items-center gap-1">
              {s.active && !s.code && (
                <Button variant="outline" size="sm" disabled={isPending} onClick={() => save(() => createPairCode(s.id))}>
                  <KeyRound className="size-4" />
                  {s.linked ? "Vincular otra PC" : "Código"}
                </Button>
              )}
              {s.linked && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Desvincular ${s.name}`}
                  disabled={isPending}
                  onClick={() => {
                    if (confirm(`¿Desvincular ${s.name}? La TV va a pedir un código nuevo.`)) {
                      save(() => unlinkScreen(s.id), "Pantalla desvinculada");
                    }
                  }}
                >
                  <Unlink className="size-4" />
                </Button>
              )}
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Editar ${s.name}`}
                onClick={() => setForm({ id: s.id, name: s.name, sector: s.sectorId ?? DISPATCH, active: s.active })}
              >
                <Pencil className="size-4" />
              </Button>
            </div>
          </div>
        ))}
      </div>

      <Dialog open={form !== null} onOpenChange={(open) => !open && setForm(null)}>
        <DialogContent className="sm:max-w-md">
          {form && (
            <form
              className="flex flex-col gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                const { id, name, active } = form;
                const sectorId = form.sector === DISPATCH ? null : form.sector;
                save(() => saveScreen({ id, name, active, sectorId }), "Pantalla guardada", () => setForm(null));
              }}
            >
              <DialogHeader>
                <DialogTitle>{form.id ? "Editar pantalla" : "Nueva pantalla"}</DialogTitle>
                <DialogDescription>Si cambiás el sector, la TV cambia sola en el momento.</DialogDescription>
              </DialogHeader>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="screenName">Nombre</Label>
                <Input
                  id="screenName"
                  required
                  placeholder="Ej: TV Parrilla"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Qué muestra</Label>
                <Select value={form.sector} onValueChange={(v) => setForm({ ...form, sector: v ?? form.sector })}>
                  <SelectTrigger className="w-full" aria-label="Qué muestra">
                    <SelectValue>{(value: string) => sectorName(value)}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {sectors.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                    <SelectItem value={DISPATCH}>{DISPATCH_NAME}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center justify-between rounded-lg border px-3 py-2">
                <Label htmlFor="screenActive">Activa</Label>
                <Switch id="screenActive" checked={form.active} onCheckedChange={(active) => setForm({ ...form, active })} />
              </div>
              <DialogFooter>
                <Button type="submit" disabled={isPending}>
                  Guardar
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
