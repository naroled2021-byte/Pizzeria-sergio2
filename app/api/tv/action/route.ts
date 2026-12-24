import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getScreen } from "@/lib/production/screens";
import { isProductionEnabled, runDispatchAction, runSectorAction } from "@/lib/production/service";

const sectorSchema = z.object({
  orderId: z.string().min(1),
  action: z.enum(["start", "done", "reopen"]),
  rev: z.number().int(),
});
const dispatchSchema = z.object({
  orderId: z.string().min(1),
  action: z.enum(["assemble", "confirm", "deliver_delivery", "deliver_customer", "undo"]),
  userId: z.string().optional(),
});

function fail(error: string, status = 400) {
  return NextResponse.json({ error }, { status });
}

// El sector sale de la pantalla vinculada y nunca del pedido que llega: así una TV no puede tocar
// el trabajo de otro sector.
export async function POST(req: NextRequest) {
  const [screen, enabled] = await Promise.all([getScreen(req), isProductionEnabled()]);
  if (!screen) return fail("Pantalla sin vincular", 401);
  if (!enabled) return fail("Las TV por sector están apagadas");
  const body = await req.json().catch(() => null);

  let result;
  if (screen.sectorId) {
    const parsed = sectorSchema.safeParse(body);
    if (!parsed.success) return fail("Esta pantalla no puede hacer eso", 403);
    const { orderId, action, rev } = parsed.data;
    result = await runSectorAction({ name: screen.name, sectorId: screen.sectorId }, orderId, action, rev);
  } else {
    const parsed = dispatchSchema.safeParse(body);
    if (!parsed.success) return fail("Esta pantalla no puede hacer eso", 403);
    const { orderId, action, userId } = parsed.data;
    result = await runDispatchAction(screen, orderId, action, userId);
  }
  return result.ok ? NextResponse.json({ ok: true }) : fail(result.error, 409);
}
