import { TvClient } from "@/components/tv/tv-client";

export const dynamic = "force-dynamic";

// La TV de un sector abierta desde el menú, como Cocina: usa el usuario del panel (ver el layout).
export default async function SectorPage({ params }: { params: Promise<{ sector: string }> }) {
  const { sector } = await params;
  return <TvClient key={sector} screen={{ sector }} />;
}
