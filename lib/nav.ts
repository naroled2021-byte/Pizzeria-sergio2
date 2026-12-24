import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  Pizza,
  ChefHat,
  Boxes,
  ShoppingCart,
  ClipboardList,
  Factory,
  Wallet,
  Users,
  UserCog,
  BarChart3,
  Settings,
  MonitorSmartphone,
  Store,
  ShieldCheck,
  CookingPot,
  Power,
  Flame,
  PackageCheck,
} from "lucide-react";

export type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  permission?: string;
  available: boolean;
};

export type SectorsMenu = { sectors: { id: string; name: string }[]; dispatch: boolean };

/** Con las TV por sector prendidas, sus pantallas ocupan en el menú el lugar de Cocina. */
export function navItems(menu: SectorsMenu | null): NavItem[] {
  if (!menu) return NAV_ITEMS;
  const screen = (label: string, slug: string, icon: LucideIcon): NavItem => ({
    label,
    href: `/cocina/${slug}`,
    icon,
    permission: "orders.manage",
    available: true,
  });
  const items = [
    ...menu.sectors.map((s) => screen(s.name, s.id, /pizz/i.test(s.name) ? Pizza : /parrill/i.test(s.name) ? Flame : CookingPot)),
    ...(menu.dispatch ? [screen("Expedición", "expedicion", PackageCheck)] : []),
  ];
  return NAV_ITEMS.flatMap((item) => (item.href === "/cocina" ? items : [item]));
}

export const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/admin", icon: LayoutDashboard, permission: "dashboard.view", available: true },
  { label: "Ventas", href: "/admin/ventas", icon: ShoppingCart, permission: "sales.create", available: true },
  { label: "Mostrador", href: "/mostrador", icon: Store, permission: "sales.create", available: true },
  { label: "Desactivar Autoservicio", href: "/admin/desactivar-autoservicio", icon: Power, available: true },
  { label: "Pedidos", href: "/admin/pedidos", icon: ClipboardList, permission: "orders.manage", available: true },
  { label: "Cocina", href: "/cocina", icon: CookingPot, permission: "orders.manage", available: true },
  { label: "Productos", href: "/admin/productos", icon: Pizza, permission: "products.manage", available: true },
  { label: "Sabores", href: "/admin/sabores", icon: ChefHat, permission: "products.manage", available: true },
  { label: "Stock", href: "/admin/stock", icon: Boxes, permission: "inventory.manage", available: true },
  { label: "Producción", href: "/admin/produccion", icon: Factory, permission: "production.manage", available: true },
  { label: "Caja", href: "/admin/caja", icon: Wallet, permission: "cash.manage", available: true },
  { label: "Clientes", href: "/admin/clientes", icon: Users, permission: "customers.manage", available: true },
  { label: "Empleados", href: "/admin/empleados", icon: UserCog, permission: "employees.manage", available: true },
  { label: "Reportes", href: "/admin/reportes", icon: BarChart3, permission: "reports.view", available: true },
  { label: "Auditoría", href: "/admin/auditoria", icon: ShieldCheck, permission: "audit.view", available: true },
  { label: "Autoservicio", href: "/autoservicio", icon: MonitorSmartphone, available: true },
  { label: "Configuración", href: "/admin/configuracion", icon: Settings, permission: "settings.manage", available: true },
];
