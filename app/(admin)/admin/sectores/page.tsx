import { requirePermission } from "@/lib/auth-helpers";
import { getSectorsPageData } from "@/lib/queries/sectors";
import { SectorsPageClient } from "@/components/sectors/sectors-page-client";

export default async function SectoresPage() {
  await requirePermission("settings.manage");
  const data = await getSectorsPageData();

  return (
    <div className="flex flex-col gap-6 pb-8">
      <div>
        <h1 className="text-2xl font-semibold">Sectores y TV</h1>
        <p className="text-sm text-muted-foreground">
          Reparte cada pedido entre las TV de los sectores. La venta y la comanda impresa siguen igual.
        </p>
      </div>
      <SectorsPageClient data={data} />
    </div>
  );
}
