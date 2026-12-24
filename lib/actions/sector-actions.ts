"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth-helpers";
import { SOUND_KEY, VOLUME_KEY } from "@/lib/production/board";
import { publishProduction } from "@/lib/production/bus";
import { newPairCode } from "@/lib/production/screens";
import { seedSectors } from "@/lib/production/seed";
import { DISPATCH_ENABLED_KEY, PRODUCTION_ENABLED_KEY } from "@/lib/production/service";

type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

const sectorSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2, "El nombre es muy corto").max(40),
  targetMinutes: z.number().int().min(1, "El tiempo tiene que ser de 1 minuto o más").max(240),
  active: z.boolean(),
});
const screenSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2, "El nombre es muy corto").max(40),
  sectorId: z.string().nullable(),
  active: z.boolean(),
});
const assignSchema = z.object({
  target: z.union([z.object({ categoryId: z.string().min(1) }), z.object({ productId: z.string().min(1) })]),
  /** null = el producto vuelve a seguir a su categoría; [] = no lo prepara ningún sector. */
  sectorIds: z.array(z.string().min(1)).max(20).nullable(),
});

async function audit(userId: string, action: string, entity: string, entityId: string | null, metadata: object) {
  await db.auditLog.create({ data: { userId, action, entity, entityId, metadata: JSON.stringify(metadata) } });
}

function changed() {
  publishProduction({ type: "config" });
  revalidatePath("/admin", "layout"); // también el menú, que lista los sectores
}

async function saveSetting(key: string, value: string) {
  await db.setting.upsert({ where: { key }, update: { value }, create: { key, value, group: "production" } });
}

export async function setProductionEnabled(enabled: boolean): Promise<ActionResult> {
  const session = await requirePermission("settings.manage");
  if (enabled && (await db.productionSector.count({ where: { active: true } })) === 0) {
    return { ok: false, error: "Primero cargá los sectores" };
  }
  await saveSetting(PRODUCTION_ENABLED_KEY, enabled === true ? "true" : "false");
  await audit(session.user.id, "sector.toggle_module", "Setting", null, { enabled: enabled === true });
  changed();
  revalidatePath("/cocina");
  return { ok: true, data: undefined };
}

export async function setDispatchEnabled(enabled: boolean): Promise<ActionResult> {
  const session = await requirePermission("settings.manage");
  await saveSetting(DISPATCH_ENABLED_KEY, enabled === true ? "true" : "false");
  await audit(session.user.id, "sector.toggle_module", "Setting", null, { expedicion: enabled === true });
  changed();
  return { ok: true, data: undefined };
}

export async function saveTvSound(input: { enabled: boolean; volume: number }): Promise<ActionResult> {
  const session = await requirePermission("settings.manage");
  const parsed = z.object({ enabled: z.boolean(), volume: z.number().int().min(0).max(100) }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Volumen inválido" };
  await saveSetting(SOUND_KEY, String(parsed.data.enabled));
  await saveSetting(VOLUME_KEY, String(parsed.data.volume));
  await audit(session.user.id, "sector.sound", "Setting", null, parsed.data);
  changed();
  return { ok: true, data: undefined };
}

/** Carga Pizzería y Parrilla con cada producto en su lugar. Solo si todavía no hay sectores. */
export async function createSuggestedSectors(): Promise<ActionResult> {
  const session = await requirePermission("settings.manage");
  const created = await seedSectors();
  if (!created) return { ok: false, error: "Ya hay sectores cargados" };

  await audit(session.user.id, "sector.save", "ProductionSector", null, { sugeridos: "Pizzería, Parrilla" });
  changed();
  return { ok: true, data: undefined };
}

export async function saveSector(input: z.input<typeof sectorSchema>): Promise<ActionResult> {
  const session = await requirePermission("settings.manage");
  const parsed = sectorSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { id, ...data } = parsed.data;

  const same = await db.productionSector.findFirst({
    where: { name: { equals: data.name, mode: "insensitive" }, ...(id && { id: { not: id } }) },
  });
  if (same) return { ok: false, error: "Ya hay un sector con ese nombre" };

  const sector = id
    ? await db.productionSector.update({ where: { id }, data })
    : await db.productionSector.create({ data: { ...data, order: (await db.productionSector.count()) + 1 } });
  await audit(session.user.id, "sector.save", "ProductionSector", sector.id, data);
  changed();
  return { ok: true, data: undefined };
}

export async function assignSectors(input: z.input<typeof assignSchema>): Promise<ActionResult> {
  const session = await requirePermission("settings.manage");
  const parsed = assignSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Datos inválidos" };
  const { target, sectorIds } = parsed.data;

  await db.$transaction([
    db.sectorAssignment.deleteMany({ where: target }),
    ...(sectorIds === null
      ? []
      : [
          db.sectorAssignment.createMany({
            data: sectorIds.length > 0 ? sectorIds.map((sectorId) => ({ ...target, sectorId })) : [{ ...target, sectorId: null }],
          }),
        ]),
  ]);
  const [entity, entityId] = "productId" in target ? ["Product", target.productId] : ["Category", target.categoryId];
  await audit(session.user.id, "sector.assign", entity, entityId, { sectorIds });
  changed();
  return { ok: true, data: undefined };
}

export async function saveScreen(input: z.input<typeof screenSchema>): Promise<ActionResult> {
  const session = await requirePermission("settings.manage");
  const parsed = screenSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { id, ...data } = parsed.data;

  const screen = id
    ? await db.productionScreen.update({ where: { id }, data })
    : await db.productionScreen.create({ data: { ...data, ...newPairCode() } });
  await audit(session.user.id, "screen.save", "ProductionScreen", screen.id, data);
  changed();
  return { ok: true, data: undefined };
}

/** Un código nuevo para vincular (o volver a vincular) una mini PC. La anterior sigue hasta que se use. */
export async function createPairCode(id: string): Promise<ActionResult<{ code: string }>> {
  const session = await requirePermission("settings.manage");
  const data = newPairCode();
  await db.productionScreen.update({ where: { id }, data });
  await audit(session.user.id, "screen.pair_code", "ProductionScreen", id, {});
  revalidatePath("/admin/sectores");
  return { ok: true, data: { code: data.pairCode } };
}

export async function unlinkScreen(id: string): Promise<ActionResult> {
  const session = await requirePermission("settings.manage");
  await db.productionScreen.update({
    where: { id },
    data: { tokenHash: null, pairCode: null, pairExpiresAt: null, lastSeenAt: null },
  });
  await audit(session.user.id, "screen.unlink", "ProductionScreen", id, {});
  changed();
  return { ok: true, data: undefined };
}
