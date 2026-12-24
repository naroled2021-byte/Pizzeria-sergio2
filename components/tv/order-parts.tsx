import { Bike, CalendarClock, Clock, MessageSquareText, Store, TriangleAlert, UtensilsCrossed } from "lucide-react";
import { cn } from "@/lib/utils";
import { ORDER_CHANNEL, ORDER_CHANNEL_LABEL, ORDER_TYPE } from "@/lib/constants";
import { formatOrderNumber } from "@/lib/format";
import { SECTOR_STATUS_LABEL, type SectorLine } from "@/lib/production/rules";
import type { TvOrder } from "@/lib/production/board";
import { STATUS_CLASS, minutesBetween, timeAR } from "@/components/tv/tv-utils";

const TYPE_INFO: Record<string, { label: string; icon: typeof Bike }> = {
  [ORDER_TYPE.DELIVERY]: { label: "Delivery", icon: Bike },
  [ORDER_TYPE.TAKEAWAY]: { label: "Retira", icon: Store },
  [ORDER_TYPE.DINE_IN]: { label: "Mesa", icon: UtensilsCrossed },
};

export function OrderHeader({ order, now, since, late }: { order: TvOrder; now: number; since: string; late: boolean }) {
  const type = TYPE_INFO[order.type];
  const selfService = order.channel === ORDER_CHANNEL.SELF_SERVICE;
  return (
    <div className={cn("px-5 pt-4 pb-3", selfService ? "bg-orange-500/15" : "bg-blue-500/15")}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-6xl leading-none font-bold tabular-nums">#{formatOrderNumber(order.channel, order.channelNumber)}</p>
          <p className={cn("mt-1.5 text-base font-bold uppercase", selfService ? "text-orange-300" : "text-blue-300")}>
            {ORDER_CHANNEL_LABEL[order.channel] ?? order.channel}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <span
            className={cn(
              "flex items-center gap-1.5 rounded-full px-4 py-1.5 text-2xl font-bold tabular-nums",
              late ? "animate-pulse bg-red-600 text-white" : "bg-white/10"
            )}
          >
            {late ? <TriangleAlert className="size-6" /> : <Clock className="size-6" />}
            {minutesBetween(since, now)} min
          </span>
          <span className="text-base text-muted-foreground tabular-nums">Entró {timeAR.format(new Date(order.enteredAt))}</span>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-lg">
        {type && (
          <span className="flex items-center gap-1.5 font-semibold">
            <type.icon className="size-5" />
            {type.label}
            {order.type === ORDER_TYPE.DINE_IN && order.tableNumber && ` ${order.tableNumber}`}
          </span>
        )}
        {order.customerName && <span className="text-muted-foreground">{order.customerName}</span>}
        {order.scheduledFor && (
          <span className="flex items-center gap-1.5 rounded-full bg-violet-500/30 px-3 font-bold text-violet-100">
            <CalendarClock className="size-5" />
            Para las {timeAR.format(new Date(order.scheduledFor))}
          </span>
        )}
      </div>
    </div>
  );
}

export function LineList({ lines, big }: { lines: SectorLine[]; big?: boolean }) {
  return (
    <ul className={cn("flex flex-col", big ? "gap-3" : "gap-1")}>
      {lines.map((line) => (
        <li key={line.key} className="flex gap-3">
          <span className={cn("shrink-0 font-bold text-[#ff5a5f] tabular-nums", big ? "min-w-12 text-4xl" : "min-w-8 text-xl")}>
            {line.quantity}×
          </span>
          <div className="min-w-0">
            <p className={cn("leading-tight font-semibold", big ? "text-3xl" : "text-xl")}>{line.name}</p>
            {line.detail.length > 0 && (
              <p className={cn("text-muted-foreground", big ? "text-xl" : "text-base")}>{line.detail.join(" · ")}</p>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={cn("rounded-full px-3 py-0.5 text-base font-bold uppercase", STATUS_CLASS[status])}>
      {SECTOR_STATUS_LABEL[status] ?? status}
    </span>
  );
}

export function OrderNotes({ notes }: { notes: string | null }) {
  if (!notes) return null;
  return (
    <p className="flex items-start gap-2 rounded-2xl bg-amber-400/20 px-4 py-2.5 text-xl whitespace-pre-line text-amber-100">
      <MessageSquareText className="mt-0.5 size-6 shrink-0 text-amber-300" />
      {notes}
    </p>
  );
}

export function Changes({ changes }: { changes: string[] }) {
  if (changes.length === 0) return null;
  return (
    <div className="rounded-2xl bg-amber-400 px-4 py-2.5 text-xl font-bold text-black">
      <p className="text-base uppercase">Cambió el pedido</p>
      {changes.map((change, i) => (
        <p key={i}>{change}</p>
      ))}
    </div>
  );
}
