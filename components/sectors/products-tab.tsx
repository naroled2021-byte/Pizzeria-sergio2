"use client";

import { cn } from "@/lib/utils";
import { assignSectors } from "@/lib/actions/sector-actions";
import type { SectorRow, SectorsPageData } from "@/lib/queries/sectors";
import { useSave } from "@/components/sectors/use-save";

function Chip({ on, faded, disabled, onClick, label, children }: {
  on: boolean;
  faded?: boolean;
  disabled: boolean;
  onClick: () => void;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
        on ? "border-primary bg-primary text-white" : "hover:border-primary",
        on && faded && "opacity-60"
      )}
    >
      {children}
    </button>
  );
}

/** Los sectores de una fila más "Ninguno" (lo suma Expedición). */
function SectorChips({ name, sectors, selected, inherited, disabled, onChange }: {
  name: string;
  sectors: SectorRow[];
  selected: string[];
  inherited?: boolean;
  disabled: boolean;
  onChange: (sectorIds: string[]) => void;
}) {
  return (
    <>
      {sectors.map((s) => (
        <Chip
          key={s.id}
          label={`${name}: ${s.name}`}
          on={selected.includes(s.id)}
          faded={inherited}
          disabled={disabled}
          onClick={() => onChange(selected.includes(s.id) ? selected.filter((id) => id !== s.id) : [...selected, s.id])}
        >
          {s.name}
        </Chip>
      ))}
      <Chip label={`${name}: ninguno`} on={selected.length === 0} faded={inherited} disabled={disabled} onClick={() => onChange([])}>
        Ninguno
      </Chip>
    </>
  );
}

export function ProductsTab({ data }: { data: SectorsPageData }) {
  const { save, isPending } = useSave();
  const sectors = data.sectors.filter((s) => s.active);
  const idsOf = (rows: SectorsPageData["assignments"]) =>
    rows.flatMap((a) => (a.sectorId && sectors.some((s) => s.id === a.sectorId) ? [a.sectorId] : []));

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <p className="rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
        Elegí a qué TV va cada categoría. Si un producto va a otro lado, marcalo en su fila; un combo puede ir a más de una.
        Con &quot;Ninguno&quot; (las bebidas) no lo prepara nadie: se suma al entregar. Los cambios valen para los pedidos nuevos.
      </p>
      {data.categories.map((category) => {
        const categorySectors = idsOf(data.assignments.filter((a) => a.categoryId === category.id));
        return (
          <section key={category.id} className="overflow-hidden rounded-2xl border bg-card">
            <div className="flex flex-wrap items-center gap-1.5 bg-muted/50 px-4 py-3">
              <h2 className="mr-auto font-semibold">{category.name}</h2>
              <SectorChips
                name={category.name}
                sectors={sectors}
                selected={categorySectors}
                disabled={isPending}
                onChange={(sectorIds) => save(() => assignSectors({ target: { categoryId: category.id }, sectorIds }))}
              />
            </div>
            <ul className="divide-y">
              {category.products.map((product) => {
                const own = data.assignments.filter((a) => a.productId === product.id);
                const inherited = own.length === 0;
                return (
                  <li key={product.id} className="flex flex-wrap items-center gap-1.5 px-4 py-2">
                    <div className="mr-auto min-w-0">
                      <p className="text-sm">{product.name}</p>
                      {product.description && <p className="text-xs text-muted-foreground">{product.description}</p>}
                    </div>
                    {!inherited && (
                      <button
                        type="button"
                        className="mr-1 text-xs text-muted-foreground underline"
                        disabled={isPending}
                        onClick={() => save(() => assignSectors({ target: { productId: product.id }, sectorIds: null }))}
                      >
                        Igual que la categoría
                      </button>
                    )}
                    <SectorChips
                      name={product.name}
                      sectors={sectors}
                      selected={inherited ? categorySectors : idsOf(own)}
                      inherited={inherited}
                      disabled={isPending}
                      onChange={(sectorIds) => save(() => assignSectors({ target: { productId: product.id }, sectorIds }))}
                    />
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
