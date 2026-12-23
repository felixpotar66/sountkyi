import {
  Cpu,
  Database,
  FlaskConical,
  FolderSearch,
  LayoutDashboard,
  Map as MapIcon,
  Sprout,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import type { MessageKey } from "./i18n/dictionary";

export interface NavItem {
  href: string;
  key: MessageKey;
  icon: LucideIcon;
  group: "analyze" | "operate";
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/overview", key: "nav.overview", icon: LayoutDashboard, group: "analyze" },
  { href: "/explore", key: "nav.explore", icon: MapIcon, group: "analyze" },
  { href: "/agriculture", key: "nav.agriculture", icon: Sprout, group: "analyze" },
  { href: "/disasters", key: "nav.disasters", icon: TriangleAlert, group: "analyze" },
  { href: "/investigations", key: "nav.investigations", icon: FolderSearch, group: "analyze" },
  { href: "/simulation", key: "nav.simulation", icon: FlaskConical, group: "operate" },
  { href: "/engine", key: "nav.engine", icon: Cpu, group: "operate" },
  { href: "/data", key: "nav.data", icon: Database, group: "operate" },
];

export function navItemForPath(pathname: string): NavItem | undefined {
  if (pathname === "/" || pathname === "/overview") return NAV_ITEMS[0];
  return NAV_ITEMS.find((n) => n.href !== "/overview" && (pathname === n.href || pathname.startsWith(n.href + "/")));
}
