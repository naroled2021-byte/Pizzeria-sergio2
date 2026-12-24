import { parseSlot } from "@/lib/production/screens";
import { TvClient } from "@/components/tv/tv-client";

export const dynamic = "force-dynamic";

// /tv es la dirección de todas las mini PC: qué sector muestra se decide en el panel. Si una misma
// computadora maneja más de una TV, las otras usan /tv/2, /tv/3...
export default async function TvPage({ params }: { params: Promise<{ slot?: string[] }> }) {
  const { slot } = await params;
  return <TvClient screen={{ slot: parseSlot(slot?.[0]) }} />;
}
