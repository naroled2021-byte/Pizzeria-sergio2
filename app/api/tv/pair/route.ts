import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { pairScreen, parseSlot } from "@/lib/production/screens";

const schema = z.object({ code: z.string().regex(/^\d{6}$/) });

export async function POST(req: NextRequest) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Ingresá los 6 números" }, { status: 400 });
  const res = NextResponse.json({ ok: true });
  const error = await pairScreen(req, res, parsed.data.code, parseSlot(req.nextUrl.searchParams.get("slot")));
  return error ? NextResponse.json({ error }, { status: 400 }) : res;
}
