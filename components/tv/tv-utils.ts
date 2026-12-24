import { SECTOR_STATUS } from "@/lib/production/rules";
import type { TvOrder, TvSector } from "@/lib/production/board";

export const timeAR = new Intl.DateTimeFormat("es-AR", {
  timeZone: "America/Argentina/Buenos_Aires",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function minutesBetween(from: string, to: number): number {
  return Math.max(0, Math.floor((to - new Date(from).getTime()) / 60_000));
}

/** Pasó el tiempo estimado del sector o, si es programado, la hora que pidió el cliente. */
export function isLate(order: TvOrder, sector: TvSector, now: number): boolean {
  if (order.cancelled || (sector.status !== SECTOR_STATUS.PENDING && sector.status !== SECTOR_STATUS.IN_PROGRESS)) return false;
  if (order.scheduledFor) return now > new Date(order.scheduledFor).getTime();
  return minutesBetween(sector.enteredAt, now) >= sector.targetMinutes;
}

export const STATUS_CLASS: Record<string, string> = {
  PENDING: "bg-white/15 text-white",
  IN_PROGRESS: "bg-sky-500 text-white",
  DONE: "bg-[#16a34a] text-white",
  CANCELLED: "bg-red-600 text-white",
};
