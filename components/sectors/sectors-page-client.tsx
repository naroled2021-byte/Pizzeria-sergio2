"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { createSuggestedSectors, setDispatchEnabled, setProductionEnabled } from "@/lib/actions/sector-actions";
import type { SectorsPageData } from "@/lib/queries/sectors";
import { ActivityTab } from "@/components/sectors/activity-tab";
import { ProductsTab } from "@/components/sectors/products-tab";
import { ScreensTab } from "@/components/sectors/screens-tab";
import { SectorsTab } from "@/components/sectors/sectors-tab";
import { useSave } from "@/components/sectors/use-save";

const REFRESH_MS = 10_000;

export function SectorsPageClient({ data }: { data: SectorsPageData }) {
  const router = useRouter();
  const { save, isPending } = useSave();

  // Para que se vea qué TV está conectada y en qué anda cada sector sin recargar.
  useEffect(() => {
    const interval = setInterval(() => router.refresh(), REFRESH_MS);
    return () => clearInterval(interval);
  }, [router]);

  if (data.sectors.length === 0) {
    return (
      <div className="flex max-w-2xl flex-col items-start gap-3 rounded-2xl border bg-card p-5">
        <p className="font-medium">Todavía no hay sectores cargados</p>
        <p className="text-sm text-muted-foreground">
          Se crean Pizzería (pizzas y empanadas) y Parrilla (parrilla, papas fritas y ensaladas), con cada producto en su
          lugar. Después podés cambiar lo que quieras.
        </p>
        <Button disabled={isPending} onClick={() => save(createSuggestedSectors, "Sectores cargados")}>
          <Wand2 className="size-4" />
          Cargar Pizzería y Parrilla
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex max-w-3xl items-center justify-between gap-3 rounded-2xl border bg-card px-4 py-3">
        <div>
          <p className="text-sm font-semibold">Usar las TV por sector</p>
          <p className="text-xs text-muted-foreground">
            {data.enabled
              ? "Activado: cada pedido se reparte entre las TV. En el menú están los sectores en lugar de Cocina."
              : "Desactivado: todo funciona como siempre, con la pantalla Cocina."}
          </p>
        </div>
        <Switch
          checked={data.enabled}
          disabled={isPending}
          aria-label="Usar las TV por sector"
          onCheckedChange={(on) => save(() => setProductionEnabled(on), on ? "TV por sector activadas" : "TV por sector desactivadas")}
        />
      </div>

      {data.enabled && (
        <div className="flex max-w-3xl items-center justify-between gap-3 rounded-2xl border bg-card px-4 py-3">
          <div>
            <p className="text-sm font-semibold">Usar la pantalla Expedición</p>
            <p className="text-xs text-muted-foreground">
              {data.dispatchEnabled
                ? "Activada: está en el menú, para quien arma y entrega los pedidos."
                : "Desactivada: cuando terminan todos los sectores, el pedido se entrega desde Pedidos."}
            </p>
          </div>
          <Switch
            checked={data.dispatchEnabled}
            disabled={isPending}
            aria-label="Usar la pantalla Expedición"
            onCheckedChange={(on) => save(() => setDispatchEnabled(on), on ? "Expedición activada" : "Expedición desactivada")}
          />
        </div>
      )}

      <Tabs defaultValue="sectors">
        <TabsList className="flex-wrap justify-start group-data-horizontal/tabs:h-auto">
          <TabsTrigger value="sectors">Sectores</TabsTrigger>
          <TabsTrigger value="products">Productos</TabsTrigger>
          <TabsTrigger value="screens">Pantallas</TabsTrigger>
          <TabsTrigger value="activity">Actividad</TabsTrigger>
        </TabsList>
        <div className="pt-4">
          <TabsContent value="sectors">
            <SectorsTab sectors={data.sectors} sound={data.sound} />
          </TabsContent>
          <TabsContent value="products">
            <ProductsTab data={data} />
          </TabsContent>
          <TabsContent value="screens">
            <ScreensTab screens={data.screens} sectors={data.sectors} />
          </TabsContent>
          <TabsContent value="activity">
            <ActivityTab enabled={data.enabled} orders={data.orders} events={data.events} />
          </TabsContent>
        </div>
      </Tabs>
    </div>
  );
}
