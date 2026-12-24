"use client";

import { useState } from "react";
import { Bike, Check, ClipboardCheck, PackageOpen, ShoppingBag, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { DARK_SCREEN_THEME } from "@/lib/dark-screen-theme";
import { ORDER_TYPE } from "@/lib/constants";
import { formatOrderNumber } from "@/lib/format";
import { DISPATCH_STATUS, SECTOR_STATUS } from "@/lib/production/rules";
import type { TvOrder } from "@/lib/production/board";
import { LineList, OrderHeader, OrderNotes, StatusBadge } from "@/components/tv/order-parts";
import type { TvActionInput } from "@/components/tv/tv-client";
import { isLate } from "@/components/tv/tv-utils";

const BIG_BUTTON = "h-16 w-full gap-2 rounded-2xl text-xl font-bold text-white";

export function DispatchBoard({
  orders,
  users,
  now,
  disabled,
  isHighlighted,
  onAction,
}: {
  orders: TvOrder[];
  users: { id: string; name: string }[];
  now: number;
  disabled: boolean;
  isHighlighted: (id: string) => boolean;
  onAction: (input: TvActionInput) => void;
}) {
  const [assembling, setAssembling] = useState<string | null>(null);
  const complete = orders
    .filter((o) => o.complete)
    .sort((a, b) => (a.completedAt ?? a.enteredAt).localeCompare(b.completedAt ?? b.enteredAt));
  const pending = orders.filter((o) => !o.complete);

  return (
    <main className="grid flex-1 grid-cols-[minmax(0,1fr)_26rem] items-start gap-5 p-5">
      <section className="flex flex-col gap-4">
        <h2 className="text-2xl font-bold text-[#4ade80] uppercase">Para entregar · {complete.length}</h2>
        {complete.length === 0 && (
          <div className="flex flex-col items-center gap-3 rounded-3xl border-2 border-dashed border-white/15 py-24 text-muted-foreground">
            <PackageOpen className="size-20" strokeWidth={1.25} />
            <p className="text-2xl">Todavía no hay pedidos completos</p>
          </div>
        )}
        <div className="grid grid-cols-[repeat(auto-fill,minmax(25rem,1fr))] items-start gap-5">
          {complete.map((order) => (
            <DispatchTicket
              key={order.id}
              order={order}
              now={now}
              disabled={disabled}
              highlighted={isHighlighted(order.id)}
              onAssemble={() => setAssembling(order.id)}
              onAction={(action) => onAction({ orderId: order.id, action })}
            />
          ))}
        </div>
      </section>

      <aside className="flex flex-col gap-3">
        <h2 className="text-2xl font-bold text-amber-300 uppercase">Faltan terminar · {pending.length}</h2>
        {pending.map((order) => (
          <article
            key={order.id}
            aria-label={`Pedido ${order.channelNumber}`}
            className={cn(
              "flex flex-col gap-2 rounded-2xl bg-card px-4 py-3 ring-2",
              order.cancelled || order.sectors.some((s) => isLate(order, s, now)) ? "ring-red-500" : "ring-white/10",
              isHighlighted(order.id) && "ring-4 ring-amber-300"
            )}
          >
            <p className="flex items-center justify-between text-3xl font-bold tabular-nums">
              #{formatOrderNumber(order.channel, order.channelNumber)}
              <span className={cn("text-base uppercase", order.cancelled ? "text-red-400" : "text-muted-foreground")}>{order.stage}</span>
            </p>
            {!order.cancelled &&
              order.sectors
                .filter((s) => s.status !== SECTOR_STATUS.CANCELLED)
                .map((sector) => (
                  <p key={sector.id} className="flex items-center justify-between gap-2 text-xl">
                    {sector.name}
                    <StatusBadge status={sector.status} />
                  </p>
                ))}
          </article>
        ))}
      </aside>

      <Dialog open={assembling !== null} onOpenChange={(open) => !open && setAssembling(null)}>
        <DialogContent className="dark bg-card text-foreground sm:max-w-2xl" style={DARK_SCREEN_THEME}>
          <DialogHeader>
            <DialogTitle className="text-3xl">¿Quién lo arma?</DialogTitle>
            <DialogDescription className="text-lg">Tocá tu nombre.</DialogDescription>
          </DialogHeader>
          <div className="grid max-h-[60vh] grid-cols-2 gap-3 overflow-y-auto p-1">
            {users.map((user) => (
              <Button
                key={user.id}
                variant="outline"
                className="h-16 rounded-2xl text-xl font-semibold"
                disabled={disabled}
                onClick={() => {
                  onAction({ orderId: assembling!, action: "assemble", userId: user.id });
                  setAssembling(null);
                }}
              >
                {user.name}
              </Button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </main>
  );
}

function DispatchTicket({
  order,
  now,
  disabled,
  highlighted,
  onAssemble,
  onAction,
}: {
  order: TvOrder;
  now: number;
  disabled: boolean;
  highlighted: boolean;
  onAssemble: () => void;
  onAction: (action: string) => void;
}) {
  const sectors = order.sectors.filter((s) => s.status !== SECTOR_STATUS.CANCELLED);
  const { status, assembledBy } = order.dispatch;
  const isDelivery = order.type === ORDER_TYPE.DELIVERY;

  return (
    <article
      aria-label={`Pedido ${order.channelNumber}`}
      className={cn("flex flex-col overflow-hidden rounded-3xl bg-card ring-2 ring-[#22c55e]/60", highlighted && "ring-4 ring-amber-300")}
    >
      <OrderHeader order={order} now={now} since={order.enteredAt} late={false} />
      <div className="flex flex-col gap-4 px-5 py-4">
        {sectors.map((sector) => (
          <div key={sector.id}>
            <p className="mb-1.5 flex items-center justify-between gap-2 text-lg font-bold text-muted-foreground uppercase">
              {sector.name}
              <StatusBadge status={sector.status} />
            </p>
            <LineList lines={sector.items} />
          </div>
        ))}
        {order.extras.length > 0 && (
          <div className="rounded-2xl bg-sky-500/15 px-4 py-3">
            <p className="mb-1.5 text-lg font-bold text-sky-200 uppercase">Agregar al armar</p>
            <LineList lines={order.extras} />
          </div>
        )}
        {order.deliveryAddress && <p className="text-xl font-semibold">{order.deliveryAddress}</p>}
        <OrderNotes notes={order.notes} />
      </div>

      <div className="mt-auto flex flex-col gap-3 border-t border-white/10 p-4">
        {status === DISPATCH_STATUS.PENDING && (
          <Button className={cn(BIG_BUTTON, "bg-sky-600 hover:bg-sky-500")} disabled={disabled} onClick={onAssemble}>
            <ShoppingBag className="size-7" />
            COMENZAR ARMADO
          </Button>
        )}
        {status !== DISPATCH_STATUS.PENDING && (
          <p className="text-center text-xl">
            {status === DISPATCH_STATUS.READY ? "Armado por" : "Lo está armando"} <strong>{assembledBy}</strong>
          </p>
        )}
        {status === DISPATCH_STATUS.ASSEMBLING && (
          <Button className={cn(BIG_BUTTON, "bg-[#16a34a] hover:bg-[#22c55e]")} disabled={disabled} onClick={() => onAction("confirm")}>
            <ClipboardCheck className="size-7" />
            CONFIRMAR PEDIDO COMPLETO
          </Button>
        )}
        {status === DISPATCH_STATUS.READY && (
          <Button
            className={cn(BIG_BUTTON, "bg-primary hover:brightness-110")}
            disabled={disabled}
            onClick={() => onAction(isDelivery ? "deliver_delivery" : "deliver_customer")}
          >
            {isDelivery ? <Bike className="size-7" /> : <Check className="size-7" />}
            {isDelivery ? "ENTREGAR A DELIVERY" : "ENTREGAR AL CLIENTE"}
          </Button>
        )}
        {status !== DISPATCH_STATUS.PENDING && (
          <Button variant="ghost" className="h-11 gap-2 text-lg text-muted-foreground" disabled={disabled} onClick={() => onAction("undo")}>
            <Undo2 className="size-5" />
            Volver a armar
          </Button>
        )}
      </div>
    </article>
  );
}
