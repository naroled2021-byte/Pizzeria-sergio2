"use client";

import { useState } from "react";
import { Delete, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

const CODE_LENGTH = 6;

/** Teclado en pantalla: la mini PC se vincula solo con el mouse. */
export function PairForm({ slot, onPaired }: { slot: number; onPaired: () => Promise<void> }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function submit(full: string) {
    setSending(true);
    try {
      const res = await fetch(`/api/tv/pair?slot=${slot}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: full }),
      });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (res.ok) {
        await onPaired();
        return;
      }
      setError(data?.error ?? "No se pudo vincular");
    } catch {
      setError("Sin conexión. Probá de nuevo.");
    }
    setCode("");
    setSending(false);
  }

  function press(digit: string) {
    if (sending || code.length >= CODE_LENGTH) return;
    const next = code + digit;
    setCode(next);
    setError(null);
    if (next.length === CODE_LENGTH) void submit(next);
  }

  return (
    <div
      className="flex flex-1 flex-col items-center justify-center gap-6 p-6 text-center outline-none"
      tabIndex={-1}
      ref={(el) => el?.focus()}
      onKeyDown={(e) => {
        if (/^\d$/.test(e.key)) press(e.key);
        if (e.key === "Backspace") setCode((c) => c.slice(0, -1));
      }}
    >
      <div>
        <h1 className="text-4xl font-bold">Vincular esta TV</h1>
        <p className="mt-2 text-xl text-muted-foreground">
          Sacá el código en el panel: Sectores y TV, pestaña Pantallas.
        </p>
      </div>
      <p aria-label="Código" className="flex h-20 items-center gap-3 text-6xl font-bold tabular-nums">
        {sending ? <Loader2 className="size-14 animate-spin" /> : code.padEnd(CODE_LENGTH, "·").split("").join(" ")}
      </p>
      {error && <p className="rounded-2xl bg-red-600 px-6 py-2 text-xl font-semibold text-white">{error}</p>}
      <div className="grid grid-cols-3 gap-3">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0"].map((digit, i) =>
          digit ? (
            <Button key={i} variant="outline" className="size-24 rounded-3xl text-4xl font-bold" onClick={() => press(digit)}>
              {digit}
            </Button>
          ) : (
            <span key={i} />
          )
        )}
        <Button
          variant="outline"
          className="size-24 rounded-3xl"
          aria-label="Borrar"
          onClick={() => setCode((c) => c.slice(0, -1))}
        >
          <Delete className="size-10" />
        </Button>
      </div>
    </div>
  );
}
