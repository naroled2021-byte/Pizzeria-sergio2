"use client";

import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { saveSector, saveTvSound } from "@/lib/actions/sector-actions";
import type { SectorRow, SectorsPageData } from "@/lib/queries/sectors";
import { useSave } from "@/components/sectors/use-save";

type Form = { id?: string; name: string; targetMinutes: string; active: boolean };

export function SectorsTab({ sectors, sound }: { sectors: SectorRow[]; sound: SectorsPageData["sound"] }) {
  const { save, isPending } = useSave();
  const [form, setForm] = useState<Form | null>(null);
  const [volume, setVolume] = useState(sound.volume);

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <div className="flex justify-end">
        <Button size="sm" onClick={() => setForm({ name: "", targetMinutes: "20", active: true })}>
          <Plus className="size-4" />
          Nuevo sector
        </Button>
      </div>
      <div className="flex flex-col gap-2">
        {sectors.map((s) => (
          <div key={s.id} className="flex items-center justify-between gap-2 rounded-2xl border bg-card px-4 py-3">
            <div>
              <p className="flex items-center gap-2 text-sm font-medium">
                {s.name}
                {!s.active && <Badge variant="secondary">Desactivado</Badge>}
              </p>
              <p className="text-xs text-muted-foreground">
                Avisa demora a los {s.targetMinutes} min · {s.pending} por hacer · {s.doneToday} terminados hoy
                {s.averageMinutes !== null && ` · tarda ${s.averageMinutes} min en promedio`}
              </p>
            </div>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Editar ${s.name}`}
              onClick={() => setForm({ id: s.id, name: s.name, targetMinutes: String(s.targetMinutes), active: s.active })}
            >
              <Pencil className="size-4" />
            </Button>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border bg-card px-4 py-3">
        <div className="flex items-center justify-between">
          <Label htmlFor="tvSound">Sonido en las TV</Label>
          <Switch
            id="tvSound"
            checked={sound.enabled}
            disabled={isPending}
            onCheckedChange={(enabled) => save(() => saveTvSound({ enabled, volume }), "Sonido guardado")}
          />
        </div>
        <div className="flex items-center gap-3">
          <Label htmlFor="tvVolume" className="shrink-0 text-xs text-muted-foreground">
            Volumen {volume}%
          </Label>
          <input
            id="tvVolume"
            type="range"
            min={0}
            max={100}
            step={10}
            value={volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            className="flex-1 accent-primary"
          />
          <Button
            size="sm"
            variant="outline"
            disabled={isPending || volume === sound.volume}
            onClick={() => save(() => saveTvSound({ enabled: sound.enabled, volume }), "Volumen guardado")}
          >
            Guardar
          </Button>
        </div>
      </div>

      <Dialog open={form !== null} onOpenChange={(open) => !open && setForm(null)}>
        <DialogContent className="sm:max-w-md">
          {form && (
            <form
              className="flex flex-col gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                save(() => saveSector({ ...form, targetMinutes: Number(form.targetMinutes) }), "Sector guardado", () => setForm(null));
              }}
            >
              <DialogHeader>
                <DialogTitle>{form.id ? "Editar sector" : "Nuevo sector"}</DialogTitle>
                <DialogDescription>
                  Si lo desactivás, lo que preparaba no va a ninguna TV: se suma al entregar. No se borra nada.
                </DialogDescription>
              </DialogHeader>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="sectorName">Nombre</Label>
                <Input id="sectorName" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="sectorMinutes">Avisar demora a los (minutos)</Label>
                <Input
                  id="sectorMinutes"
                  type="number"
                  min={1}
                  max={240}
                  required
                  value={form.targetMinutes}
                  onChange={(e) => setForm({ ...form, targetMinutes: e.target.value })}
                />
              </div>
              <div className="flex items-center justify-between rounded-lg border px-3 py-2">
                <Label htmlFor="sectorActive">Activo</Label>
                <Switch id="sectorActive" checked={form.active} onCheckedChange={(active) => setForm({ ...form, active })} />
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
