"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BellRing, CheckCircle2, ChefHat, Maximize, Power, Volume2, WifiOff } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatOrderNumber } from "@/lib/format";
import { DISPATCH_STATUS, SECTOR_STATUS } from "@/lib/production/rules";
import { playTvSound, unlockSound, type TvSound } from "@/lib/production/tv-sound";
import type { TvBoard, TvOrder } from "@/lib/production/board";
import { DispatchBoard } from "@/components/tv/dispatch-board";
import { PairForm } from "@/components/tv/pair-form";
import { SectorTicket } from "@/components/tv/sector-ticket";
import { useTvBoard } from "@/components/tv/use-tv-board";
import { isLate, timeAR } from "@/components/tv/tv-utils";

const HIGHLIGHT_MS = 15_000;
const NOTICE_MS = 8_000;

type Notice = { id: number; text: string; good: boolean };
export type TvActionInput = { orderId: string; action: string; rev?: number; userId?: string };

/** Compara lo que se veía con lo que llegó: qué avisar, qué resaltar y con qué sonido. */
function whatHappened(next: TvBoard, previous: TvBoard) {
  const own = next.screen.sectorId;
  const notices: { text: string; good: boolean }[] = [];
  const highlight: string[] = [];
  const sounds = new Set<TvSound>();

  for (const order of next.orders) {
    const before = previous.orders.find((o) => o.id === order.id);
    const number = `#${formatOrderNumber(order.channel, order.channelNumber)}`;
    if (!before) {
      highlight.push(order.id);
      if (own || order.complete) sounds.add("new");
      continue;
    }
    if (order.cancelled && !before.cancelled) {
      notices.push({ text: `Pedido ${number} CANCELADO`, good: false });
      highlight.push(order.id);
      sounds.add("late");
      continue;
    }
    if (order.complete && !before.complete) {
      notices.push({ text: `Pedido ${number} COMPLETO`, good: true });
      highlight.push(order.id);
      sounds.add("complete");
      continue;
    }
    for (const sector of order.sectors) {
      const old = before.sectors.find((s) => s.id === sector.id);
      if (sector.id !== own && sector.status === SECTOR_STATUS.DONE && old && old.status !== SECTOR_STATUS.DONE) {
        notices.push({ text: `${sector.name.toUpperCase()} terminó el pedido ${number}`, good: true });
        highlight.push(order.id);
        sounds.add("sector");
      }
      if ((!old && before) || (old && sector.rev !== old.rev)) {
        notices.push({ text: `Cambió el pedido ${number}: ${sector.changes.at(-1) ?? "revisalo"}`, good: false });
        highlight.push(order.id);
        sounds.add("new");
      }
    }
  }
  return { notices, highlight, sounds };
}

function sortForSector(orders: TvOrder[], sectorId: string): TvOrder[] {
  // Primero lo que este sector todavía tiene que hacer; lo terminado queda al final, a la vista.
  const rank = (o: TvOrder) =>
    o.complete ? 2 : o.sectors.find((s) => s.id === sectorId)?.status === SECTOR_STATUS.DONE ? 1 : 0;
  return [...orders].sort((a, b) => rank(a) - rank(b) || a.enteredAt.localeCompare(b.enteredAt));
}

/** "slot": mini PC vinculada con un código. "sector": abierta desde el menú con el usuario del panel. */
export function TvClient({ screen }: { screen: { slot: number } | { sector: string } }) {
  const fromMenu = "sector" in screen;
  const query = fromMenu ? `sector=${encodeURIComponent(screen.sector)}` : `slot=${screen.slot}`;
  const [notices, setNotices] = useState<Notice[]>([]);
  const [highlighted, setHighlighted] = useState<Record<string, number>>({});
  const [soundReady, setSoundReady] = useState(true);
  const [clockOffset, setClockOffset] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState<string | null>(null);

  const handleBoard = useCallback((next: TvBoard, previous: TvBoard | null) => {
    const offset = next.now - Date.now();
    setClockOffset(offset);
    setNow(Date.now());
    if (!previous || !next.enabled || !previous.enabled || previous.screen.sectorId !== next.screen.sectorId) return;

    const { notices: found, highlight, sounds } = whatHappened(next, previous);
    const own = next.screen.sectorId;
    const lateAt = (board: TvBoard, order: TvOrder) =>
      order.sectors.some((s) => (own ? s.id === own : true) && isLate(order, s, board.now));
    if (next.orders.some((o) => lateAt(next, o) && previous.orders.some((p) => p.id === o.id && !lateAt(previous, p)))) {
      sounds.add("late");
    }
    if (next.sound.enabled) {
      const sound = (["late", "complete", "new", "sector"] as const).find((s) => sounds.has(s));
      if (sound) playTvSound(sound, next.sound.volume);
    }
    if (highlight.length > 0) {
      const until = Date.now() + HIGHLIGHT_MS;
      setHighlighted((h) => ({ ...h, ...Object.fromEntries(highlight.map((id) => [id, until])) }));
    }
    if (found.length > 0) {
      const items = found.map((n) => ({ ...n, id: Math.random() }));
      setNotices((list) => [...list, ...items].slice(-3));
      setTimeout(() => setNotices((list) => list.filter((n) => !items.some((i) => i.id === n.id))), NOTICE_MS);
    }
  }, []);

  const { board, paired, online, lastSync, refresh } = useTvBoard(query, handleBoard);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);

  // El sonido se habilita con el primer clic en cualquier lado (o solo, si la mini PC lo permite).
  useEffect(() => {
    const unlock = () => void unlockSound().then(setSoundReady);
    unlock();
    window.addEventListener("pointerdown", unlock);
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);

  // Que la mini PC no apague la TV mientras está abierta.
  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    const request = async () => {
      if (document.visibilityState === "visible") lock = await navigator.wakeLock?.request("screen").catch(() => undefined);
    };
    void request();
    document.addEventListener("visibilitychange", request);
    return () => {
      document.removeEventListener("visibilitychange", request);
      void lock?.release().catch(() => {});
    };
  }, []);

  async function act(input: TvActionInput) {
    if (busy) return;
    setBusy(input.orderId);
    try {
      const res = await fetch(`/api/tv/action?${query}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
        signal: AbortSignal.timeout(15_000),
      });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) toast.error(data?.error ?? "No se pudo guardar. Probá de nuevo.");
    } catch {
      toast.error("Sin conexión: no se guardó. Probá de nuevo.");
    }
    await refresh();
    setBusy(null);
  }

  if (paired === false && !fromMenu) return <PairForm slot={screen.slot} onPaired={refresh} />;
  if (paired === false) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center">
        <p className="text-3xl font-semibold">Hay que volver a entrar con tu usuario</p>
        <Button size="lg" className="h-14 rounded-2xl px-8 text-xl" nativeButton={false} render={<a href="/login" />}>
          Entrar
        </Button>
      </div>
    );
  }
  if (!board) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 text-2xl text-muted-foreground">
        {online ? "Conectando…" : "Sin conexión. Reintentando…"}
      </div>
    );
  }

  const serverNow = now + clockOffset;
  const { sectorId } = board.screen;
  const orders = sectorId ? sortForSector(board.orders, sectorId) : board.orders;
  const pendingCount = sectorId
    ? orders.filter((o) => !o.cancelled && o.sectors.some((s) => s.id === sectorId && s.status !== SECTOR_STATUS.DONE)).length
    : orders.filter((o) => o.complete && o.dispatch.status !== DISPATCH_STATUS.DELIVERED).length;
  const isHighlighted = (id: string) => (highlighted[id] ?? 0) > now;

  return (
    <div className="flex flex-1 flex-col">
      <header className="sticky top-0 z-20 flex items-center gap-4 border-b bg-background/95 px-6 py-3 backdrop-blur">
        {fromMenu && (
          <Button
            variant="ghost"
            size="icon"
            className="size-12"
            nativeButton={false}
            render={<Link href="/admin/pedidos" />}
            aria-label="Volver al panel"
          >
            <ArrowLeft className="size-7" />
          </Button>
        )}
        <div className="size-12 shrink-0 overflow-hidden rounded-full bg-white p-0.5 ring-2 ring-primary">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo2.png" alt="" className="size-full object-contain" />
        </div>
        <h1 className="flex items-center gap-3 text-3xl font-bold uppercase">
          {board.screen.sectorName}
          <span className="rounded-full bg-primary px-3.5 py-0.5 text-2xl text-white tabular-nums">{pendingCount}</span>
        </h1>
        <span className="ml-auto text-3xl font-bold tabular-nums">{timeAR.format(serverNow)}</span>
        {!soundReady && board.sound.enabled && (
          <Button size="lg" className="h-12 animate-pulse gap-2 rounded-2xl px-5 text-lg font-bold">
            <Volume2 className="size-6" />
            Activar sonido
          </Button>
        )}
        <Button
          variant="outline"
          size="icon"
          className="size-12 rounded-2xl"
          aria-label="Pantalla completa"
          onClick={() => {
            if (document.fullscreenElement) void document.exitFullscreen();
            else void document.documentElement.requestFullscreen?.().catch(() => {});
          }}
        >
          <Maximize className="size-6" />
        </Button>
      </header>

      {!online && (
        <div role="alert" className="flex items-center justify-center gap-3 bg-red-600 px-6 py-3 text-2xl font-bold text-white">
          <WifiOff className="size-7" />
          SIN CONEXIÓN · reintentando
          {lastSync && <span className="text-lg font-medium">Última actualización: {timeAR.format(lastSync + clockOffset)}</span>}
        </div>
      )}

      {notices.length > 0 && (
        <div className="fixed inset-x-0 bottom-6 z-30 flex flex-col items-center gap-3 px-6">
          {notices.map((notice) => (
            <p
              key={notice.id}
              className={cn(
                "flex items-center gap-3 rounded-3xl px-8 py-4 text-3xl font-bold shadow-2xl",
                notice.good ? "bg-[#16a34a] text-white" : "bg-amber-400 text-black"
              )}
            >
              {notice.good ? <CheckCircle2 className="size-9" /> : <BellRing className="size-9" />}
              {notice.text}
            </p>
          ))}
        </div>
      )}

      {!board.enabled ? (
        <Empty icon={Power} title="Las TV por sector están apagadas" text="Se prenden en el panel, en Sectores y TV." />
      ) : !sectorId ? (
        <DispatchBoard
          orders={orders}
          users={board.users}
          now={serverNow}
          disabled={!online || busy !== null}
          isHighlighted={isHighlighted}
          onAction={act}
        />
      ) : orders.length === 0 ? (
        <Empty icon={ChefHat} title="No hay pedidos para preparar" text="Los nuevos aparecen solos." />
      ) : (
        <main className="grid grid-cols-[repeat(auto-fill,minmax(27rem,1fr))] items-start gap-5 p-5">
          {orders.map((order) => (
            <SectorTicket
              key={order.id}
              order={order}
              sectorId={sectorId}
              now={serverNow}
              busy={busy === order.id}
              disabled={!online || busy !== null}
              highlighted={isHighlighted(order.id)}
              onAction={act}
            />
          ))}
        </main>
      )}
    </div>
  );
}

function Empty({ icon: Icon, title, text }: { icon: typeof Power; title: string; text: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center text-muted-foreground">
      <Icon className="size-24" strokeWidth={1.25} />
      <p className="text-3xl font-semibold text-foreground">{title}</p>
      <p className="text-xl">{text}</p>
    </div>
  );
}
