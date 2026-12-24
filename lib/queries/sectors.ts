import { db } from "@/lib/db";
import { startOfDayAR } from "@/lib/date-ar";
import { formatOrderNumber } from "@/lib/format";
import { SOUND_KEY, VOLUME_KEY, getProductionOrders } from "@/lib/production/board";
import { SECTOR_STATUS } from "@/lib/production/rules";
import { APP_VERSION, SCREEN_OFFLINE_MS } from "@/lib/production/screens";
import { DISPATCH_ENABLED_KEY, PRODUCTION_ENABLED_KEY } from "@/lib/production/service";

export type SectorRow = {
  id: string;
  name: string;
  active: boolean;
  targetMinutes: number;
  pending: number;
  doneToday: number;
  averageMinutes: number | null;
};

export async function getSectorsPageData() {
  const today = startOfDayAR();
  const [settings, sectors, categories, assignments, screens, todayRows, events] = await Promise.all([
    db.setting.findMany({ where: { key: { in: [PRODUCTION_ENABLED_KEY, DISPATCH_ENABLED_KEY, SOUND_KEY, VOLUME_KEY] } } }),
    db.productionSector.findMany({ orderBy: [{ order: "asc" }, { name: "asc" }] }),
    db.category.findMany({
      orderBy: { order: "asc" },
      include: { products: { where: { active: true }, orderBy: [{ order: "asc" }, { name: "asc" }] } },
    }),
    db.sectorAssignment.findMany(),
    db.productionScreen.findMany({ orderBy: { createdAt: "asc" } }),
    db.orderSector.findMany({
      where: { status: SECTOR_STATUS.DONE, finishedAt: { gte: today } },
      select: { sectorId: true, startedAt: true, finishedAt: true },
    }),
    db.productionEvent.findMany({ orderBy: { createdAt: "desc" }, take: 60, include: { order: true, sector: true } }),
  ]);
  const map = Object.fromEntries(settings.map((s) => [s.key, s.value]));
  const enabled = map[PRODUCTION_ENABLED_KEY] === "true";
  const orders = enabled ? await getProductionOrders() : [];
  const now = Date.now();

  return {
    enabled,
    dispatchEnabled: map[DISPATCH_ENABLED_KEY] === "true",
    sound: { enabled: map[SOUND_KEY] !== "false", volume: Number(map[VOLUME_KEY] ?? 70) },
    sectors: sectors.map((s): SectorRow => {
      const done = todayRows.filter((r) => r.sectorId === s.id);
      // Los que se marcaron listos sin "Iniciar" no dicen cuánto tardaron.
      const times = done
        .map((r) => (r.startedAt && r.finishedAt ? r.finishedAt.getTime() - r.startedAt.getTime() : 0))
        .filter((ms) => ms > 1000);
      return {
        id: s.id,
        name: s.name,
        active: s.active,
        targetMinutes: s.targetMinutes,
        pending: orders.filter((o) =>
          o.sectors.some((x) => x.id === s.id && (x.status === SECTOR_STATUS.PENDING || x.status === SECTOR_STATUS.IN_PROGRESS))
        ).length,
        doneToday: done.length,
        averageMinutes: times.length > 0 ? Math.round(times.reduce((a, b) => a + b, 0) / times.length / 60_000) : null,
      };
    }),
    categories: categories.map((c) => ({
      id: c.id,
      name: c.name,
      products: c.products.map((p) => ({ id: p.id, name: p.name, description: p.description })),
    })),
    assignments: assignments.map((a) => ({ categoryId: a.categoryId, productId: a.productId, sectorId: a.sectorId })),
    screens: screens.map((s) => ({
      id: s.id,
      name: s.name,
      sectorId: s.sectorId,
      active: s.active,
      linked: s.tokenHash !== null,
      connected: s.tokenHash !== null && !!s.lastSeenAt && now - s.lastSeenAt.getTime() < SCREEN_OFFLINE_MS,
      code: s.pairCode && s.pairExpiresAt && s.pairExpiresAt.getTime() > now ? s.pairCode : null,
      lastSeenAt: s.lastSeenAt?.toISOString() ?? null,
      ip: s.ip,
      upToDate: s.version === APP_VERSION,
      version: s.version || null,
    })),
    orders: orders.map((o) => ({
      id: o.id,
      number: formatOrderNumber(o.channel, o.channelNumber),
      channel: o.channel,
      stage: o.stage,
      enteredAt: o.enteredAt,
      sectors: o.sectors.map((s) => ({ id: s.id, name: s.name, status: s.status })),
    })),
    events: events.map((e) => ({
      id: e.id,
      number: formatOrderNumber(e.order.channel, e.order.channelNumber),
      channel: e.order.channel,
      type: e.type,
      sectorName: e.sector?.name ?? null,
      actor: e.actor,
      detail: e.detail,
      createdAt: e.createdAt.toISOString(),
    })),
  };
}

export type SectorsPageData = Awaited<ReturnType<typeof getSectorsPageData>>;
