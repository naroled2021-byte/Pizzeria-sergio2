import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { ORDER_STATUS } from "@/lib/constants";
import type { SectorsMenu } from "@/lib/nav";
import { publishProduction } from "@/lib/production/bus";
import { seedSectors } from "@/lib/production/seed";
import {
  DISPATCH_NAME,
  DISPATCH_STATUS,
  SECTOR_STATUS,
  allSectorsDone,
  diffLines,
  parseChanges,
  parseLines,
  sameLines,
  sectorsForProduct,
  toLines,
} from "@/lib/production/rules";

export const PRODUCTION_ENABLED_KEY = "production.enabled";
/** Expedición en el menú. Apagada, los pedidos completos se entregan desde Pedidos. */
export const DISPATCH_ENABLED_KEY = "production.dispatch";
const ORDERS_PANEL = "Panel de Pedidos";
const OPEN_STATUSES: string[] = [ORDER_STATUS.PREPARING, ORDER_STATUS.READY];

type Result = { ok: true } | { ok: false; error: string };
type Tx = Prisma.TransactionClient;

/**
 * Pizzería y Parrilla vienen prendidas, y la primera vez se cargan solas. Si no se puede (por ejemplo,
 * faltan las tablas en la base) queda la pantalla Cocina de siempre, sin afectar al resto del sistema.
 */
export async function isProductionEnabled(): Promise<boolean> {
  const setting = await db.setting.findUnique({ where: { key: PRODUCTION_ENABLED_KEY } });
  if (setting?.value === "false") return false;
  try {
    if (await db.productionSector.findFirst({ where: { active: true } })) return true;
    return await seedSectors();
  } catch (error) {
    console.error("[sectores] no disponibles, sigue la pantalla Cocina:", error instanceof Error ? error.message : error);
    return false;
  }
}

/** Lo que va en el menú en lugar de Cocina, o null mientras el módulo está apagado. */
export async function getSectorsMenu(): Promise<SectorsMenu | null> {
  if (!(await isProductionEnabled())) return null;
  const [sectors, dispatch] = await Promise.all([
    db.productionSector.findMany({
      where: { active: true },
      select: { id: true, name: true },
      orderBy: [{ order: "asc" }, { name: "asc" }],
    }),
    db.setting.findUnique({ where: { key: DISPATCH_ENABLED_KEY } }),
  ]);
  return { sectors, dispatch: dispatch?.value === "true" };
}

/** Bloquea el pedido: dos sectores que terminan a la vez pasan de a uno y el último lo completa. */
async function lock(tx: Tx, orderId: string) {
  await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${orderId} FOR UPDATE`;
}

/** El pedido bloqueado sin sus productos: es lo único que hace falta para cambiar un estado. */
async function lockOrderStatus(tx: Tx, orderId: string) {
  await lock(tx, orderId);
  return tx.order.findUnique({ where: { id: orderId }, include: { sectors: true, production: true } });
}

async function lockOrder(tx: Tx, orderId: string) {
  await lock(tx, orderId);
  return tx.order.findUnique({
    where: { id: orderId },
    include: {
      items: { include: { product: true, flavors: { include: { flavor: true } } } },
      sectors: true,
      production: true,
    },
  });
}

async function logEvent(tx: Tx, orderId: string, type: string, actor: string, sectorId?: string | null, detail?: string) {
  await tx.productionEvent.create({ data: { orderId, type, actor, sectorId: sectorId ?? null, detail: detail ?? null } });
}

/** Cambia el estado del pedido original y lo deja en Auditoría, igual que desde Pedidos. */
async function moveOrder(
  tx: Tx,
  order: { id: string; number: number },
  from: string,
  to: string,
  actor: string,
  userId: string | null = null
) {
  await tx.order.update({ where: { id: order.id }, data: { status: to } });
  await tx.auditLog.create({
    data: {
      userId,
      action: "order.status_change",
      entity: "Order",
      entityId: order.id,
      metadata: JSON.stringify({ number: order.number, from, to, desde: actor }),
    },
  });
}

/** Terminaron todos: el pedido pasa a "Listo para entregar" y a Expedición. */
async function completeOrder(tx: Tx, order: { id: string; number: number; status: string }, actor: string) {
  await tx.orderProduction.update({ where: { orderId: order.id }, data: { completedAt: new Date() } });
  if (order.status === ORDER_STATUS.PREPARING) {
    await moveOrder(tx, order, ORDER_STATUS.PREPARING, ORDER_STATUS.READY, actor);
  }
  await logEvent(tx, order.id, "order_all_sectors_completed", actor);
}

const RESET_ASSEMBLY = {
  status: DISPATCH_STATUS.PENDING,
  completedAt: null,
  assembledById: null,
  assembledByName: null,
  assemblyStartedAt: null,
  assembledAt: null,
};

/**
 * Pone al día los sectores de un pedido con lo que tiene cargado: los crea la primera vez y después
 * refleja lo agregado, lo cambiado y lo cancelado. Se puede llamar las veces que sea.
 */
export async function syncOrder(orderId: string) {
  const [assignments, sectors] = await Promise.all([
    db.sectorAssignment.findMany(),
    db.productionSector.findMany({ where: { active: true } }),
  ]);
  await db.$transaction(
    async (tx) => {
      const order = await lockOrder(tx, orderId);
      if (!order) return;

      if (order.status === ORDER_STATUS.CANCELLED) {
        const open = order.sectors.filter((s) => s.status !== SECTOR_STATUS.CANCELLED);
        if (open.length === 0) return;
        await tx.orderSector.updateMany({ where: { orderId }, data: { status: SECTOR_STATUS.CANCELLED } });
        await logEvent(tx, orderId, "order_cancelled", "Sistema");
        return;
      }
      if (!OPEN_STATUSES.includes(order.status)) return;

      const lines = toLines(order.items);
      const isNew = !order.production;
      if (order.production && sameLines(parseLines(order.production.items), lines)) return;

      const activeIds = new Set(sectors.map((s) => s.id));
      const previous = order.production ? parseLines(order.production.items) : [];
      const previousKeys = new Set(previous.map((l) => l.key));

      const wanted = new Map<string, Set<string>>();
      const add = (sectorId: string, key: string) =>
        wanted.set(sectorId, (wanted.get(sectorId) ?? new Set<string>()).add(key));
      for (const item of order.items) {
        // Lo que ya estaba repartido se queda donde está, aunque después cambie la configuración.
        if (previousKeys.has(item.id)) {
          for (const row of order.sectors) {
            if (parseLines(row.items).some((l) => l.key === item.id)) add(row.sectorId, item.id);
          }
        } else {
          for (const sectorId of sectorsForProduct(item.product, assignments, activeIds)) add(sectorId, item.id);
        }
      }

      // Un pedido que ya estaba listo cuando se prendió el módulo no vuelve a la cocina.
      const initialStatus = isNew && order.status === ORDER_STATUS.READY ? SECTOR_STATUS.DONE : SECTOR_STATUS.PENDING;
      let needsWork = diffLines(previous, lines).needsWork;
      if (isNew) needsWork = false;

      const newRows: Prisma.OrderSectorCreateManyInput[] = [];
      const newEvents: Prisma.ProductionEventCreateManyInput[] = [];
      for (const [sectorId, keys] of wanted) {
        const sectorLines = lines.filter((l) => keys.has(l.key));
        const row = order.sectors.find((s) => s.sectorId === sectorId);
        if (!row) {
          const changes = isNew ? [] : diffLines([], sectorLines).changes;
          newRows.push({ orderId, sectorId, status: initialStatus, items: sectorLines, changes });
          newEvents.push({
            orderId,
            sectorId,
            type: "order_sector_created",
            actor: "Sistema",
            detail: changes.join(", ") || null,
          });
          continue;
        }
        const before = row.status === SECTOR_STATUS.CANCELLED ? [] : parseLines(row.items);
        if (row.status !== SECTOR_STATUS.CANCELLED && sameLines(before, sectorLines)) continue;
        const diff = diffLines(before, sectorLines);
        const reopen = diff.needsWork && (row.status === SECTOR_STATUS.DONE || row.status === SECTOR_STATUS.CANCELLED);
        await tx.orderSector.update({
          where: { id: row.id },
          data: {
            items: sectorLines,
            changes: [...parseChanges(row.changes), ...diff.changes].slice(-8),
            rev: { increment: 1 },
            ...(reopen && { status: SECTOR_STATUS.PENDING, startedAt: null, finishedAt: null, finishedBy: null }),
          },
        });
        await logEvent(
          tx,
          orderId,
          reopen ? "order_sector_reopened" : "order_sector_updated",
          "Sistema",
          sectorId,
          diff.changes.join(", ")
        );
      }

      if (newRows.length > 0) {
        await tx.orderSector.createMany({ data: newRows });
        await tx.productionEvent.createMany({ data: newEvents });
      }

      for (const row of order.sectors) {
        if (wanted.has(row.sectorId) || row.status === SECTOR_STATUS.CANCELLED) continue;
        const { changes } = diffLines(parseLines(row.items), []);
        await tx.orderSector.update({
          where: { id: row.id },
          data: { status: SECTOR_STATUS.CANCELLED, changes, rev: { increment: 1 } },
        });
        await logEvent(tx, orderId, "order_sector_cancelled", "Sistema", row.sectorId, changes.join(", "));
      }

      if (isNew) {
        await tx.orderProduction.createMany({ data: [{ orderId, items: lines }] });
      } else {
        // Algo cambió: lo que se haya armado hay que volver a controlarlo.
        await tx.orderProduction.update({ where: { orderId }, data: { items: lines, ...RESET_ASSEMBLY } });
      }

      const rows = isNew ? newRows.map((row) => ({ status: row.status! })) : await tx.orderSector.findMany({ where: { orderId } });
      if (allSectorsDone(rows)) {
        await completeOrder(tx, order, "Sistema");
      } else if (order.status === ORDER_STATUS.READY && needsWork) {
        await moveOrder(tx, order, ORDER_STATUS.READY, ORDER_STATUS.PREPARING, "Producto agregado");
      }
    },
    { timeout: 15000 }
  );
}

/**
 * Lo llaman las acciones de siempre (venta, edición, estado, cancelación) después de guardar. Nunca
 * falla hacia afuera: un problema en las TV no puede frenar una venta.
 */
export async function notifyOrderChanged(orderId: string, move?: { from: string; to: string }) {
  try {
    if (!(await isProductionEnabled())) return;
    await syncOrder(orderId);
    // Autorizar no mueve a los sectores: recién empiezan.
    if (move && move.from !== move.to && move.from !== ORDER_STATUS.RECEIVED) await applyPanelMove(orderId, move.from, move.to);
    publishProduction({ type: "order_sector_updated", orderId });
  } catch (error) {
    console.error("[sectores] no se pudo actualizar el pedido", orderId, error);
  }
}

/** Alguien movió el pedido entero desde Pedidos: los sectores lo acompañan. */
async function applyPanelMove(orderId: string, from: string, to: string) {
  await db.$transaction(
    async (tx) => {
      const order = await lockOrderStatus(tx, orderId);
      if (!order?.production || order.status !== to) return;
      const now = new Date();

      if (to === ORDER_STATUS.READY || to === ORDER_STATUS.DELIVERED) {
        const closed = await tx.orderSector.updateMany({
          where: { orderId, status: { in: [SECTOR_STATUS.PENDING, SECTOR_STATUS.IN_PROGRESS] } },
          data: { status: SECTOR_STATUS.DONE, finishedAt: now, finishedBy: ORDERS_PANEL },
        });
        if (closed.count > 0) await logEvent(tx, orderId, "order_all_sectors_completed", ORDERS_PANEL);
        await tx.orderProduction.update({
          where: { orderId },
          data: {
            completedAt: order.production.completedAt ?? now,
            ...(to === ORDER_STATUS.DELIVERED
              ? { status: DISPATCH_STATUS.DELIVERED, deliveredAt: now }
              : from === ORDER_STATUS.DELIVERED && {
                  // Se marcó entregado por error: vuelve a Expedición como estaba.
                  status: order.production.assembledAt ? DISPATCH_STATUS.READY : DISPATCH_STATUS.PENDING,
                  deliveredAt: null,
                  deliveredTo: null,
                }),
          },
        });
        if (to === ORDER_STATUS.DELIVERED) await logEvent(tx, orderId, "order_dispatched", ORDERS_PANEL);
      } else if (to === ORDER_STATUS.PREPARING && OPEN_STATUSES.concat(ORDER_STATUS.DELIVERED).includes(from)) {
        await tx.orderSector.updateMany({
          where: { orderId, status: SECTOR_STATUS.DONE },
          data: { status: SECTOR_STATUS.IN_PROGRESS, finishedAt: null, finishedBy: null },
        });
        await tx.orderProduction.update({ where: { orderId }, data: { ...RESET_ASSEMBLY, deliveredAt: null } });
        await logEvent(tx, orderId, "order_sector_reopened", ORDERS_PANEL);
      }
    },
    { timeout: 15000 }
  );
}

export type SectorAction = "start" | "done" | "reopen";

/** Un sector solo puede tocar su propia parte: el sector sale de la pantalla vinculada. */
export async function runSectorAction(
  screen: { name: string; sectorId: string },
  orderId: string,
  action: SectorAction,
  rev: number
): Promise<Result> {
  const result = await db.$transaction<Result & { event?: string }>(
    async (tx) => {
      const order = await lockOrderStatus(tx, orderId);
      const row = order?.sectors.find((s) => s.sectorId === screen.sectorId);
      if (!order || !row || !order.production) return { ok: false, error: "Ese pedido ya no está en este sector" };
      if (order.status === ORDER_STATUS.CANCELLED || row.status === SECTOR_STATUS.CANCELLED) {
        return { ok: false, error: "Este pedido fue cancelado" };
      }
      if (!OPEN_STATUSES.includes(order.status)) return { ok: false, error: "Este pedido ya fue entregado" };

      const target =
        action === "done" ? SECTOR_STATUS.DONE : SECTOR_STATUS.IN_PROGRESS;
      if (row.status === target) return { ok: true }; // doble clic o dos personas a la vez
      if (action === "start" && row.status !== SECTOR_STATUS.PENDING) return { ok: true };
      if (action === "done" && row.rev !== rev) {
        return { ok: false, error: "El pedido cambió: revisalo antes de marcarlo listo" };
      }
      if (action === "reopen") {
        if (row.status !== SECTOR_STATUS.DONE) return { ok: true };
        if (order.production.status !== DISPATCH_STATUS.PENDING) {
          return { ok: false, error: "Expedición ya lo está armando" };
        }
      }

      const now = new Date();
      await tx.orderSector.update({
        where: { id: row.id },
        data: {
          status: target,
          startedAt: row.startedAt ?? now,
          finishedAt: action === "done" ? now : null,
          finishedBy: action === "done" ? screen.name : null,
        },
      });
      const event =
        action === "start" ? "order_sector_started" : action === "done" ? "order_sector_completed" : "order_sector_reopened";
      await logEvent(tx, orderId, event, screen.name, screen.sectorId);

      const others = order.sectors.filter((s) => s.id !== row.id);
      if (action === "done" && allSectorsDone(others)) {
        await completeOrder(tx, order, screen.name);
        return { ok: true, event: "order_ready_for_dispatch" };
      }
      if (action === "reopen") {
        await tx.orderProduction.update({ where: { orderId }, data: RESET_ASSEMBLY });
        if (order.status === ORDER_STATUS.READY) {
          await moveOrder(tx, order, ORDER_STATUS.READY, ORDER_STATUS.PREPARING, screen.name);
        }
      }
      return { ok: true, event };
    },
    { timeout: 15000 }
  );
  if (result.ok && result.event) publishProduction({ type: result.event, orderId });
  return result.ok ? { ok: true } : result;
}

export type DispatchAction = "assemble" | "confirm" | "deliver_delivery" | "deliver_customer" | "undo";

export async function runDispatchAction(
  screen: { name: string },
  orderId: string,
  action: DispatchAction,
  userId?: string
): Promise<Result> {
  const user = userId ? await db.user.findFirst({ where: { id: userId, active: true } }) : null;
  const result = await db.$transaction<Result & { event?: string }>(
    async (tx) => {
      const order = await lockOrder(tx, orderId);
      const production = order?.production;
      if (!order || !production) return { ok: false, error: "Pedido no encontrado" };
      if (order.status === ORDER_STATUS.CANCELLED) return { ok: false, error: "Este pedido fue cancelado" };
      if (!OPEN_STATUSES.includes(order.status)) return { ok: true }; // ya entregado
      if (!allSectorsDone(order.sectors)) return { ok: false, error: "Todavía falta terminar un sector" };
      if (!sameLines(parseLines(production.items), toLines(order.items))) {
        return { ok: false, error: "El pedido cambió: revisalo de nuevo" };
      }

      const now = new Date();
      const actor = production.assembledByName ?? user?.name ?? screen.name;
      const responsible = { assembledById: user?.id, assembledByName: user?.name };

      if (action === "undo") {
        if (production.status === DISPATCH_STATUS.PENDING) return { ok: true };
        await tx.orderProduction.update({
          where: { orderId },
          data: { ...RESET_ASSEMBLY, completedAt: production.completedAt },
        });
        await logEvent(tx, orderId, "order_assembly_undone", actor);
        return { ok: true, event: "order_sector_updated" };
      }
      if (action === "assemble") {
        if (production.status !== DISPATCH_STATUS.PENDING) return { ok: true };
        if (!user) return { ok: false, error: "Elegí quién lo arma" };
        await tx.orderProduction.update({
          where: { orderId },
          data: { status: DISPATCH_STATUS.ASSEMBLING, assemblyStartedAt: now, ...responsible },
        });
        await logEvent(tx, orderId, "order_assembly_started", user.name);
        return { ok: true, event: "order_sector_updated" };
      }
      if (action === "confirm") {
        if (production.status === DISPATCH_STATUS.READY) return { ok: true };
        if (production.status !== DISPATCH_STATUS.ASSEMBLING) return { ok: false, error: "Primero comenzá el armado" };
        await tx.orderProduction.update({
          where: { orderId },
          data: { status: DISPATCH_STATUS.READY, assembledAt: now },
        });
        await logEvent(tx, orderId, "order_assembled", actor);
        return { ok: true, event: "order_sector_updated" };
      }

      if (production.status !== DISPATCH_STATUS.READY) return { ok: false, error: "Primero confirmá el pedido completo" };
      const deliveredTo = action === "deliver_delivery" ? "DELIVERY" : "CUSTOMER";
      await tx.orderProduction.update({
        where: { orderId },
        data: { status: DISPATCH_STATUS.DELIVERED, deliveredAt: now, deliveredTo },
      });
      await moveOrder(tx, order, order.status, ORDER_STATUS.DELIVERED, DISPATCH_NAME, production.assembledById);
      await logEvent(tx, orderId, "order_dispatched", actor, null, deliveredTo === "DELIVERY" ? "Al delivery" : "Al cliente");
      return { ok: true, event: "order_dispatched" };
    },
    { timeout: 15000 }
  );
  if (result.ok && result.event) publishProduction({ type: result.event, orderId });
  return result.ok ? { ok: true } : result;
}
