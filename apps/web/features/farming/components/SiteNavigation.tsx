"use client";

import { Home, MapPinned, Sprout, FolderOpen, MessagesSquare } from "lucide-react";
import { Link, useLocation } from "../navigation";
import { useI18n } from "../lib/useI18n";
import { useApp } from "../lib/AppContext";
import { fieldDestination } from "../lib/field-destination";

export function SiteNavigation() {
  const { pathname } = useLocation();
  const { t, language } = useI18n();
  const { activeFarm } = useApp();
  const items = [
    { to: "/", label: t("nav.home"), icon: Home, active: pathname === "/" || pathname.startsWith("/explore") },
    {
      to: activeFarm ? fieldDestination(activeFarm) : "/draw",
      label: t("nav.fieldPlanning"),
      icon: MapPinned,
      active:
        !pathname.startsWith("/agromind/") &&
        !pathname.startsWith("/explore") &&
        pathname !== "/" &&
        pathname !== "/farms" &&
        pathname !== "/advisor",
    },
    {
      to: "/agromind/prices",
      label: t("nav.cropPrices"),
      icon: Sprout,
      active: pathname.startsWith("/agromind/"),
    },
    {
      to: "/farms",
      label: t("nav.savedFields"),
      icon: FolderOpen,
      active: pathname === "/farms",
    },
    {
      to: "/advisor",
      label: t("nav.advisor"),
      icon: MessagesSquare,
      active: pathname === "/advisor",
    },
  ] as const;

  return (
    <nav
      aria-label={language === "my" ? "အဓိက လမ်းညွှန်" : "Main navigation"}
      className="site-side-navigation"
    >
      <p className="site-nav-eyebrow">{language === "my" ? "လုပ်ငန်းခွင်" : "Workspace"}</p>
      {items.map(({ to, label, icon: Icon, active }) => (
        <Link
          key={label}
          to={to}
          aria-label={label}
          title={label}
          aria-current={active ? "page" : undefined}
          className={`site-nav-link${active ? " is-active" : ""}`}
        >
          <Icon size={18} strokeWidth={active ? 2.1 : 1.8} aria-hidden="true" />
          <span>{label}</span>
        </Link>
      ))}
    </nav>
  );
}
