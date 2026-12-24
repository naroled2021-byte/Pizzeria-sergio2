"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { GeneralTab } from "@/components/settings/general-tab";
import { CashPinCard } from "@/components/settings/cash-pin-card";
import { AppearanceTab } from "@/components/settings/appearance-tab";
import { PaymentMethodsTab } from "@/components/settings/payment-methods-tab";
import { CategoriesTab } from "@/components/settings/categories-tab";
import { PromotionsTab } from "@/components/settings/promotions-tab";
import { PrintTab } from "@/components/settings/print-tab";
import { AutoservicioTab } from "@/components/settings/autoservicio-tab";
import { PROMOTIONS_ENABLED_KEY } from "@/lib/promotions";
import type { CategoryRow, PaymentMethodRow, PromotionProductOption, PromotionRow } from "@/components/settings/types";

export function SettingsPageClient({
  settingsMap,
  hasCashPin,
  paymentMethods,
  categories,
  promotions,
  promotionProducts,
}: {
  settingsMap: Record<string, string>;
  hasCashPin: boolean;
  paymentMethods: PaymentMethodRow[];
  categories: CategoryRow[];
  promotions: PromotionRow[];
  promotionProducts: PromotionProductOption[];
}) {
  return (
    <Tabs defaultValue="general">
      <TabsList className="flex-wrap justify-start group-data-horizontal/tabs:h-auto">
        <TabsTrigger value="general">General</TabsTrigger>
        <TabsTrigger value="appearance">Apariencia</TabsTrigger>
        <TabsTrigger value="payments">Métodos de pago</TabsTrigger>
        <TabsTrigger value="categories">Categorías</TabsTrigger>
        <TabsTrigger value="promotions">Promociones</TabsTrigger>
        <TabsTrigger value="print">Impresión</TabsTrigger>
        <TabsTrigger value="autoservicio">Autoservicio</TabsTrigger>
        <TabsTrigger value="sectors">Sectores y TV</TabsTrigger>
      </TabsList>

      <div className="pt-4">
        <TabsContent value="general">
          <GeneralTab settingsMap={settingsMap} />
          <CashPinCard hasCashPin={hasCashPin} />
        </TabsContent>
        <TabsContent value="appearance">
          <AppearanceTab settingsMap={settingsMap} />
        </TabsContent>
        <TabsContent value="payments">
          <PaymentMethodsTab methods={paymentMethods} />
        </TabsContent>
        <TabsContent value="categories">
          <CategoriesTab categories={categories} />
        </TabsContent>
        <TabsContent value="promotions">
          <PromotionsTab
            promotions={promotions}
            products={promotionProducts}
            enabled={settingsMap[PROMOTIONS_ENABLED_KEY] === "true"}
          />
        </TabsContent>
        <TabsContent value="print">
          <PrintTab settingsMap={settingsMap} />
        </TabsContent>
        <TabsContent value="autoservicio">
          <AutoservicioTab settingsMap={settingsMap} />
        </TabsContent>
        <TabsContent value="sectors">
          <div className="flex max-w-2xl flex-col items-start gap-3 rounded-2xl border bg-card p-4">
            <p className="text-sm text-muted-foreground">
              Qué productos van a la pantalla de cada sector (Pizzería, Parrilla), a los cuántos minutos avisa la demora y
              el sonido.
            </p>
            <Button nativeButton={false} render={<Link href="/admin/sectores" />}>
              Configurar sectores y TV
            </Button>
          </div>
        </TabsContent>
      </div>
    </Tabs>
  );
}
