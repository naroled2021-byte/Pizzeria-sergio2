import { Badge } from "@/components/ui/badge";
import { ORDER_CHANNEL_LABEL } from "@/lib/constants";
import { formatDateTimeAR } from "@/lib/date-ar";
import { SECTOR_STATUS_LABEL } from "@/lib/production/rules";
import type { SectorsPageData } from "@/lib/queries/sectors";

const EVENT_LABEL: Record<string, string> = {
  order_sector_created: "Entró",
  order_sector_started: "Empezó",
  order_sector_completed: "Terminó",
  order_sector_reopened: "Volvió a preparación",
  order_sector_updated: "Cambió el pedido",
  order_sector_cancelled: "Se canceló su parte",
  order_all_sectors_completed: "Pedido completo",
  order_assembly_started: "Empezó el armado",
  order_assembly_undone: "Volvió a armarse",
  order_assembled: "Pedido armado",
  order_dispatched: "Entregado",
  order_cancelled: "Pedido cancelado",
};

export function ActivityTab({ enabled, orders, events }: Pick<SectorsPageData, "enabled" | "orders" | "events">) {
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">Pedidos en curso</h2>
        {orders.length === 0 && (
          <p className="text-sm text-muted-foreground">
            {enabled ? "No hay pedidos en curso." : "Se ven cuando las TV por sector están activadas."}
          </p>
        )}
        {orders.map((o) => (
          <div key={o.id} className="flex flex-wrap items-center gap-2 rounded-2xl border bg-card px-4 py-2.5 text-sm">
            <span className="font-semibold">#{o.number}</span>
            <span className="text-xs text-muted-foreground">{ORDER_CHANNEL_LABEL[o.channel]}</span>
            <Badge>{o.stage}</Badge>
            <span className="ml-auto flex flex-wrap gap-1.5">
              {o.sectors.map((s) => (
                <Badge key={s.id} variant="outline">
                  {s.name}: {SECTOR_STATUS_LABEL[s.status]}
                </Badge>
              ))}
            </span>
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">Últimos movimientos</h2>
        <ul className="divide-y rounded-2xl border bg-card">
          {events.length === 0 && <li className="px-4 py-3 text-sm text-muted-foreground">Todavía no hay movimientos.</li>}
          {events.map((e) => (
            <li key={e.id} className="flex flex-wrap gap-x-2 px-4 py-2 text-sm">
              <span className="font-medium">#{e.number}</span>
              <span>
                {EVENT_LABEL[e.type] ?? e.type}
                {e.sectorName && ` · ${e.sectorName}`}
              </span>
              {e.detail && <span className="text-muted-foreground">{e.detail}</span>}
              <span className="ml-auto text-xs text-muted-foreground">
                {e.actor} · {formatDateTimeAR(new Date(e.createdAt))}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
