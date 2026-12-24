"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { TvBoard } from "@/lib/production/board";

// Con la conexión abierta los cambios llegan al instante y esta consulta es solo un respaldo.
const POLL_CONNECTED_MS = 10_000;
const POLL_FALLBACK_MS = 3_000;
const TIMEOUT_MS = 8_000;

export type TvState = {
  board: TvBoard | null;
  /** null = todavía no se sabe; false = hay que vincularla. */
  paired: boolean | null;
  online: boolean;
  lastSync: number | null;
};

/** "query" dice qué pantalla es: ?slot=1 (vinculada con código) o ?sector=... (abierta desde el menú). */
export function useTvBoard(query: string, onBoard: (next: TvBoard, previous: TvBoard | null) => void) {
  const [state, setState] = useState<TvState>({ board: null, paired: null, online: true, lastSync: null });
  const previous = useRef<TvBoard | null>(null);
  const requested = useRef(0);
  const applied = useRef(0);
  const onBoardRef = useRef(onBoard);
  useEffect(() => {
    onBoardRef.current = onBoard;
  }, [onBoard]);

  const refresh = useCallback(async () => {
    const id = ++requested.current;
    try {
      const version = previous.current?.version ?? "";
      const res = await fetch(`/api/tv/board?${query}&v=${encodeURIComponent(version)}`, {
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (id < applied.current) return; // llegó tarde: ya se mostró algo más nuevo
      if (res.status === 401) {
        applied.current = id;
        previous.current = null;
        setState({ board: null, paired: false, online: true, lastSync: Date.now() });
        return;
      }
      if (!res.ok) throw new Error(String(res.status));
      const board = (await res.json()) as TvBoard;
      if (id < applied.current) return;
      applied.current = id;
      // Se instaló una versión nueva del sistema: la TV se recarga sola.
      if (previous.current && previous.current.version !== board.version) {
        window.location.reload();
        return;
      }
      onBoardRef.current(board, previous.current);
      previous.current = board;
      setState({ board, paired: true, online: true, lastSync: Date.now() });
    } catch {
      if (id >= applied.current) setState((s) => ({ ...s, online: false }));
    }
  }, [query]);

  const { paired } = state;
  useEffect(() => {
    let connected = false;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const loop = async () => {
      await refresh();
      if (!stopped) timer = setTimeout(loop, connected ? POLL_CONNECTED_MS : POLL_FALLBACK_MS);
    };
    void loop();

    let source: EventSource | null = null;
    let retry: ReturnType<typeof setTimeout>;
    const connect = () => {
      source = new EventSource(`/api/tv/stream?${query}`);
      source.onopen = () => {
        connected = true;
        void refresh(); // recupera lo que haya pasado mientras estuvo cortada
      };
      source.onmessage = () => void refresh();
      source.onerror = () => {
        connected = false;
        // Si el servidor respondió con error el navegador no reintenta solo.
        if (source?.readyState === EventSource.CLOSED && !stopped) retry = setTimeout(connect, POLL_FALLBACK_MS);
      };
    };
    if (paired) connect();

    return () => {
      stopped = true;
      clearTimeout(timer);
      clearTimeout(retry);
      source?.close();
    };
  }, [refresh, query, paired]);

  return { ...state, refresh };
}
