import type { NextRequest } from "next/server";
import { subscribeProduction } from "@/lib/production/bus";
import { getScreen } from "@/lib/production/screens";

export const dynamic = "force-dynamic";

const PING_MS = 20_000;

// Conexión abierta con cada TV (Server-Sent Events). El navegador se reconecta solo si se corta.
export async function GET(req: NextRequest) {
  const screen = await getScreen(req);
  if (!screen) return new Response(null, { status: 401 });

  const encoder = new TextEncoder();
  let close = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (text: string) => {
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          close();
        }
      };
      const unsubscribe = subscribeProduction((message) => send(`data: ${JSON.stringify(message)}\n\n`));
      const ping = setInterval(() => send(": ping\n\n"), PING_MS);
      close = () => {
        clearInterval(ping);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // ya estaba cerrada
        }
      };
      req.signal.addEventListener("abort", () => close());
      send("retry: 2000\n\n");
    },
    cancel() {
      close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no", // que nginx no retenga los avisos
    },
  });
}
