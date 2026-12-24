"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

type Result = { ok: true } | { ok: false; error: string };

/** Guarda, avisa y refresca la página. */
export function useSave() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  function save(action: () => Promise<Result>, message?: string, onDone?: () => void) {
    startTransition(async () => {
      const res = await action();
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      if (message) toast.success(message);
      onDone?.();
      router.refresh();
    });
  }
  return { save, isPending };
}
