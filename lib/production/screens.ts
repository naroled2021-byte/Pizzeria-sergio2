import "server-only";
import { createHash, randomBytes, randomInt } from "crypto";
import { existsSync, readFileSync } from "fs";
import { join } from "path";
import type { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";

// Cada mini PC se vincula una sola vez con un código de 6 números. Queda identificada por un token
// en una cookie; en la base solo se guarda su hash. Qué sector muestra lo decide el servidor.

export const PAIR_CODE_MINUTES = 15;
const COOKIE_MAX_AGE = 400 * 24 * 60 * 60; // el máximo que aceptan los navegadores; se renueva con el uso
const SEEN_EVERY_MS = 15_000;
/** Sin señales por más de este tiempo, el panel la muestra desconectada. */
export const SCREEN_OFFLINE_MS = 45_000;

/** Cambia con cada instalación: las TV lo comparan y se recargan solas. */
export const APP_VERSION = (() => {
  const file = join(/* turbopackIgnore: true */ process.cwd(), ".next", "BUILD_ID");
  return existsSync(file) ? readFileSync(file, "utf8").trim() : "dev";
})();

/** /tv, /tv/2, /tv/3: una misma computadora puede manejar más de una TV. */
export function parseSlot(value: string | null | undefined): number {
  const slot = Number(value ?? 1);
  return Number.isInteger(slot) && slot >= 1 && slot <= 9 ? slot : 1;
}

function cookieName(slot: number): string {
  return `tv_screen_${slot}`;
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function requestIp(req: NextRequest): string | null {
  return req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? null;
}

function setScreenCookie(req: NextRequest, res: NextResponse, slot: number, token: string) {
  const proto = req.headers.get("x-forwarded-proto") ?? req.nextUrl.protocol;
  res.cookies.set(cookieName(slot), token, {
    httpOnly: true,
    sameSite: "lax",
    secure: proto.startsWith("https"),
    path: "/",
    maxAge: COOKIE_MAX_AGE,
  });
}

/** En la dirección de una pantalla del menú, la que muestra Expedición en vez de un sector. */
export const DISPATCH_SLUG = "expedicion";

/** Pantalla abierta desde el menú, como Cocina: entra con el usuario del panel, sin código. */
async function getUserScreen(sectorId: string) {
  const session = await auth();
  if (!session?.user?.permissions?.includes("orders.manage")) return null;
  const screen = { id: null, name: session.user.name ?? "Usuario", lastSeenAt: null, version: null };
  if (sectorId === DISPATCH_SLUG) return { ...screen, sectorId: null, sector: null };
  const sector = await db.productionSector.findFirst({ where: { id: sectorId, active: true } });
  return sector ? { ...screen, sectorId: sector.id, sector } : null;
}

export async function getScreen(req: NextRequest) {
  const sectorId = req.nextUrl.searchParams.get("sector");
  if (sectorId) return getUserScreen(sectorId);
  const token = req.cookies.get(cookieName(parseSlot(req.nextUrl.searchParams.get("slot"))))?.value;
  if (!token) return null;
  const screen = await db.productionScreen.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { sector: true },
  });
  return screen?.active ? screen : null;
}

/** Deja registrada la última señal de la pantalla, sin escribir en cada consulta. */
export async function touchScreen(
  req: NextRequest,
  res: NextResponse,
  screen: { id: string | null; lastSeenAt: Date | null; version: string | null },
  version: string
) {
  if (!screen.id) return;
  if (screen.lastSeenAt && Date.now() - screen.lastSeenAt.getTime() < SEEN_EVERY_MS && screen.version === version) return;
  await db.productionScreen.update({
    where: { id: screen.id },
    data: { lastSeenAt: new Date(), ip: requestIp(req), version: version.slice(0, 60) },
  });
  const slot = parseSlot(req.nextUrl.searchParams.get("slot"));
  const token = req.cookies.get(cookieName(slot))?.value;
  if (token) setScreenCookie(req, res, slot, token);
}

export function newPairCode() {
  return {
    pairCode: String(randomInt(100_000, 1_000_000)),
    pairExpiresAt: new Date(Date.now() + PAIR_CODE_MINUTES * 60_000),
  };
}

// Freno a quien pruebe códigos al azar. Es para todos juntos porque la IP se puede falsear.
const MAX_FAILS_PER_MINUTE = 10;
let failures: number[] = [];

export async function pairScreen(req: NextRequest, res: NextResponse, code: string, slot: number): Promise<string | null> {
  const now = Date.now();
  failures = failures.filter((t) => now - t < 60_000);
  if (failures.length >= MAX_FAILS_PER_MINUTE) return "Demasiados intentos. Esperá un minuto.";

  const token = randomBytes(32).toString("base64url");
  // El código sirve una sola vez: el mismo paso que lo usa lo borra.
  const updated = await db.productionScreen.updateMany({
    where: { pairCode: code, active: true, pairExpiresAt: { gt: new Date() } },
    data: { tokenHash: hashToken(token), pairCode: null, pairExpiresAt: null },
  });
  if (updated.count === 0) {
    failures.push(now);
    return "Código incorrecto o vencido";
  }
  setScreenCookie(req, res, slot, token);
  return null;
}
