import type { Metadata } from "next";
import { DARK_SCREEN_THEME } from "@/lib/dark-screen-theme";

export const metadata: Metadata = { title: "TV · Pizzería Sergio" };

// TV de los sectores: no usa el usuario del panel, cada mini PC se vincula con su propio código.
export default function TvLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="dark flex min-h-screen flex-col bg-background text-foreground" style={DARK_SCREEN_THEME}>
      {children}
    </div>
  );
}
