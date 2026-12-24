import "server-only";
import { db } from "@/lib/db";
import { ORDER_STATUS } from "@/lib/constants";
import { publishProduction } from "@/lib/production/bus";
import { APP_VERSION } from "@/lib/production/screens";
import { PRODUCTION_ENABLED_KEY, syncOrder } from "@/lib/production/service";
import {
  DISPATCH_NAME,
  DISPATCH_STATUS,
  SECTOR_STATUS,
  allSectorsDone,
  orderStage,
  parseChanges,
  parseLines,
  sameLines,
  toLines,
  type SectorLine,
} from "@/lib/production/rules";

export const SOUND_KEY = "production.sound";
export const VOLUME_KEY = "production.volume";

/** Un pedido completo sigue un rato en las TV de los sectores, para que todos lo vean terminado. */
const COMPLETE_VISIBLE_MS = 5 * 60_000;
const CANCELLED_VISIBLE_MS = 3 * 60_000;
const RECONCILE_EVERY_MS = 10_000;

export type TvSector = {
  id: string;
  name: string;
  status: string;
  items: SectorLine[];
  changes: string[];
  rev: number;
  targetMinutes: number;
  enteredAt: string;
  startedAt: string | null;
  finishedAt: string | null;
};

export type TvOrder = {
  id: string;
  channel: string;
  channelNumber: number;
  type: string;
  tableNumber: string | null;
  customerName: string | null;
  deliveryAddress: string | null;
  notes: string | null;
  scheduledFor: string | null;
  enteredAt: string;
  completedAt: string | null;
  cancelled: boolean;
  complete: boolean;
  stage: string;
  dispatch: { status: string; assembledBy: string | null };
  sectors: TvSector[];
  /** Lo que no prepara ningún sector (bebidas): se suma en Expedición. */
  extras: SectorLine[];
};

export type TvBoard = {
  enabled: boolean;
  version: string;
  now: number;
  screen: { name: string; sectorId: string | null; sectorName: string };
  sound: { enabled: boolean; volume: number };
  users: { id: string; name: string }[];
  orders: TvOrder[];
};

function openOrdersWhere() {
  return {
    OR: [
      {
        status: { in: [ORDER_STATUS.PREPARING, ORDER_STATUS.READY] },
        createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
      },
      {
        status: ORDER_STATUS.CANCELLED,
        sectors: { some: { updatedAt: { gte: new Date(Date.now() - CANCELLED_VISIBLE_MS) } } },
      },
    ],
  };
}

const globalForReconcile = globalThis as unknown as { productionReconciledAt?: number };

/**
 * Red de seguridad: cada pedido se reparte al guardarse, y esto recupera lo que haya quedado afuera
 * (un reinicio justo en el medio, o los que ya estaban en curso al prender el módulo). Corre aparte,
 * para no demorar a las TV.
 */
function reconcileInBackground() {
  if (Date.now() - (globalForReconcile.productionReconciledAt ?? 0) < RECONCILE_EVERY_MS) return;
  globalForReconcile.productionReconciledAt = Date.now();
  void reconcileOrders().catch((error) => console.error("[sectores] no se pudo revisar los pedidos", error));
}

export async function reconcileOrders() {
  const orders = await db.order.findMany({
    where: openOrdersWhere(),
    include: {
      items: { include: { product: true, flavors: { include: { flavor: true } } } },
      production: true,
      sectors: true,
    },
    orderBy: { createdAt: "asc" },
  });
  const outdated = orders.filter((o) =>
    o.status === ORDER_STATUS.CANCELLED
      ? o.sectors.some((s) => s.status !== SECTOR_STATUS.CANCELLED)
      : !o.production || !sameLines(parseLines(o.production.items), toLines(o.items))
  );
  for (const order of outdated) {
    await syncOrder(order.id).catch((error) => console.error("[sectores] no se pudo repartir", order.id, error));
  }
  if (outdated.length > 0) publishProduction({ type: "order_sector_updated" });
}

/** Los pedidos en curso con todos sus sectores. Consultas en paralelo: es lo que espera cada TV. */
export async function getProductionOrders(): Promise<TvOrder[]> {
  reconcileInBackground();
  const where = openOrdersWhere();
  const [orders, productions, rows, sectorList] = await Promise.all([
    db.order.findMany({ where, include: { customer: { select: { name: true } } }, orderBy: { createdAt: "asc" } }),
    db.orderProduction.findMany({ where: { order: where } }),
    db.orderSector.findMany({ where: { order: where } }),
    db.productionSector.findMany({ orderBy: [{ order: "asc" }, { name: "asc" }] }),
  ]);

  return orders.flatMap((o) => {
    const production = productions.find((p) => p.orderId === o.id);
    if (!production) return [];
    const own = rows.filter((r) => r.orderId === o.id);
    const cancelled = o.status === ORDER_STATUS.CANCELLED;
    const taken = new Set(own.flatMap((s) => parseLines(s.items).map((l) => l.key)));
    return [
      {
        id: o.id,
        channel: o.channel,
        channelNumber: o.channelNumber,
        type: o.type,
        tableNumber: o.tableNumber,
        customerName: o.customer?.name ?? null,
        deliveryAddress: o.deliveryAddress,
        notes: o.notes,
        scheduledFor: o.scheduledFor?.toISOString() ?? null,
        enteredAt: production.createdAt.toISOString(),
        completedAt: production.completedAt?.toISOString() ?? null,
        cancelled,
        complete: !cancelled && allSectorsDone(own),
        stage: orderStage(o.status, own, production.status),
        dispatch: { status: production.status, assembledBy: production.assembledByName },
        sectors: sectorList.flatMap((sector) => {
          const s = own.find((r) => r.sectorId === sector.id);
          if (!s) return [];
          return [
            {
              id: sector.id,
              name: sector.name,
              status: s.status,
              items: parseLines(s.items),
              changes: parseChanges(s.changes),
              rev: s.rev,
              targetMinutes: sector.targetMinutes,
              enteredAt: s.createdAt.toISOString(),
              startedAt: s.startedAt?.toISOString() ?? null,
              finishedAt: s.finishedAt?.toISOString() ?? null,
            },
          ];
        }),
        extras: parseLines(production.items).filter((l) => !taken.has(l.key)),
      },
    ];
  });
}

export async function getTvBoard(
  screen: { name: string; sectorId: string | null; sector: { name: string } | null },
  enabled: boolean
): Promise<TvBoard> {
  const isDispatch = !screen.sectorId;
  const [settings, orders, users] = await Promise.all([
    db.setting.findMany({ where: { key: { in: [PRODUCTION_ENABLED_KEY, SOUND_KEY, VOLUME_KEY] } } }),
    enabled ? getProductionOrders() : [],
    enabled && isDispatch
      ? db.user.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } })
      : [],
  ]);
  const map = Object.fromEntries(settings.map((s) => [s.key, s.value]));
  const now = Date.now();

  return {
    enabled,
    version: APP_VERSION,
    now,
    screen: { name: screen.name, sectorId: screen.sectorId, sectorName: screen.sector?.name ?? DISPATCH_NAME },
    sound: { enabled: map[SOUND_KEY] !== "false", volume: Number(map[VOLUME_KEY] ?? 70) },
    users,
    orders: orders.filter((o) => {
      if (isDispatch) return o.dispatch.status !== DISPATCH_STATUS.DELIVERED;
      const own = o.sectors.find((s) => s.id === screen.sectorId);
      if (!own) return false;
      if (o.complete) return !o.completedAt || now - new Date(o.completedAt).getTime() < COMPLETE_VISIBLE_MS;
      return true;
    }),
  };
}
