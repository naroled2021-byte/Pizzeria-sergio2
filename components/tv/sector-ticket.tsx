import { Check, CheckCircle2, Flame, Hourglass, Loader2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { kitchenNotes } from "@/lib/order-notes";
import { DISPATCH_STATUS, SECTOR_STATUS } from "@/lib/production/rules";
import type { TvOrder } from "@/lib/production/board";
import { Changes, LineList, OrderHeader, OrderNotes, StatusBadge } from "@/components/tv/order-parts";
import type { TvActionInput } from "@/components/tv/tv-client";
import { isLate } from "@/components/tv/tv-utils";

export function SectorTicket({
  order,
  sectorId,
  now,
  busy,
  disabled,
  highlighted,
  onAction,
}: {
  order: TvOrder;
  sectorId: string;
  now: number;
  busy: boolean;
  disabled: boolean;
  highlighted: boolean;
  onAction: (input: TvActionInput) => void;
}) {
  const own = order.sectors.find((s) => s.id === sectorId)!;
  const others = order.sectors.filter((s) => s.id !== sectorId);
  const waiting = others.filter((s) => s.status === SECTOR_STATUS.PENDING || s.status === SECTOR_STATUS.IN_PROGRESS);
  const cancelled = order.cancelled || own.status === SECTOR_STATUS.CANCELLED;
  const done = own.status === SECTOR_STATUS.DONE;
  const late = isLate(order, own, now);

  return (
    <article
      aria-label={`Pedido ${order.channelNumber}`}
      className={cn(
        "flex flex-col overflow-hidden rounded-3xl bg-card ring-2",
        cancelled ? "ring-red-600" : order.complete ? "ring-[#22c55e]" : late ? "ring-red-500" : "ring-white/10",
        highlighted && "ring-4 ring-amber-300"
      )}
    >
      <OrderHeader order={order} now={now} since={own.enteredAt} late={late} />

      <div className="flex flex-col gap-4 px-5 py-4">
        {cancelled && (
          <p className="rounded-2xl bg-red-600 px-4 py-3 text-center text-3xl font-bold text-white">
            {order.cancelled ? "PEDIDO CANCELADO" : "ESTA PARTE SE CANCELÓ"}
          </p>
        )}
        {!cancelled && !done && <Changes changes={own.changes} />}
        <div className={cn((cancelled || done) && "opacity-60", cancelled && "line-through")}>
          <LineList lines={own.items} big />
        </div>
        <OrderNotes notes={kitchenNotes(order.notes)} />

        {(others.length > 0 || order.extras.length > 0) && (
          <section className="flex flex-col gap-3 rounded-2xl border-2 border-dashed border-white/25 px-4 py-3">
            <h3 className="text-base font-bold text-amber-200 uppercase">Otra parte del pedido</h3>
            {others.map((sector) => (
              <div key={sector.id}>
                <p className="mb-1 flex items-center justify-between gap-2 text-xl font-bold uppercase">
                  {sector.name}
                  <StatusBadge status={sector.status} />
                </p>
                <LineList lines={sector.items} />
              </div>
            ))}
            {order.extras.length > 0 && (
              <p className="text-lg text-muted-foreground">
                Se agrega al entregar: {order.extras.map((l) => `${l.quantity}x ${l.name}`).join(", ")}
              </p>
            )}
          </section>
        )}
      </div>

      {!cancelled && (
        <div className="mt-auto flex flex-col gap-3 border-t border-white/10 p-4">
          {order.complete ? (
            <p className="flex items-center justify-center gap-2 rounded-2xl bg-[#16a34a] px-4 py-3 text-center text-2xl font-bold text-white">
              <CheckCircle2 className="size-8 shrink-0" />
              PEDIDO COMPLETO
            </p>
          ) : done ? (
            <p className="flex items-center justify-center gap-2 rounded-2xl bg-amber-400 px-4 py-3 text-center text-xl font-bold text-black uppercase">
              <Hourglass className="size-7 shrink-0" />
              {own.name} terminada – Esperando {waiting.map((s) => s.name).join(" y ")}
            </p>
          ) : null}

          {done ? (
            order.dispatch.status === DISPATCH_STATUS.PENDING && (
              <Button
                variant="ghost"
                className="h-11 gap-2 text-lg text-muted-foreground"
                disabled={disabled}
                onClick={() => onAction({ orderId: order.id, action: "reopen", rev: own.rev })}
              >
                <Undo2 className="size-5" />
                Todavía no está listo
              </Button>
            )
          ) : (
            <div className="flex gap-3">
              {own.status === SECTOR_STATUS.PENDING ? (
                <Button
                  className="h-16 flex-1 gap-2 rounded-2xl bg-sky-600 text-xl font-bold text-white hover:bg-sky-500"
                  disabled={disabled}
                  onClick={() => onAction({ orderId: order.id, action: "start", rev: own.rev })}
                >
                  <Flame className="size-7" />
                  INICIAR
                </Button>
              ) : (
                <span className="flex h-16 flex-1 items-center justify-center rounded-2xl bg-sky-500/20 text-xl font-bold text-sky-200">
                  EN PREPARACIÓN
                </span>
              )}
              <Button
                className="h-16 flex-1 gap-2 rounded-2xl bg-[#16a34a] text-xl font-bold text-white hover:bg-[#22c55e]"
                disabled={disabled}
                onClick={() => onAction({ orderId: order.id, action: "done", rev: own.rev })}
              >
                {busy ? <Loader2 className="size-7 animate-spin" /> : <Check className="size-7" />}
                PEDIDO LISTO
              </Button>
            </div>
          )}
        </div>
      )}
    </article>
  );
}
