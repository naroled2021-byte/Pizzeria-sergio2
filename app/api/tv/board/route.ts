import { NextResponse, type NextRequest } from "next/server";
import { getTvBoard } from "@/lib/production/board";
import { getScreen, touchScreen } from "@/lib/production/screens";
import { isProductionEnabled } from "@/lib/production/service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const [screen, enabled] = await Promise.all([getScreen(req), isProductionEnabled()]);
  if (!screen) return NextResponse.json({ error: "Pantalla sin vincular" }, { status: 401 });
  const res = NextResponse.json(await getTvBoard(screen, enabled), { headers: { "Cache-Control": "no-store" } });
  await touchScreen(req, res, screen, req.nextUrl.searchParams.get("v") ?? "");
  return res;
}
