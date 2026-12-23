"use client";

import { Button } from "@/features/farming/ui/button";
import { useLocation } from "../navigation";
import { MapPinned, Map } from "lucide-react";
import { Link } from "../navigation";
import { useI18n } from "../lib/useI18n";
import { useApp } from "../lib/AppContext";

export function ProcessNavigation() {
  const { pathname } = useLocation();
  const { language } = useI18n();
  const my = language === "my";
  const { activeFarm } = useApp();
  const fieldPath = activeFarm?.setup ? "/results" : activeFarm ? "/setup" : "/draw";
  const items = [
    {
      path: fieldPath,
      label: my ? "လယ်ကွင်းစီမံရန်" : "Field planning",
      icon: Map,
      active:
        ["/draw", "/setup", "/results"].includes(pathname) ||
        pathname.startsWith("/rotation/") ||
        pathname.startsWith("/story/"),
    },
    {
      path: "/farms",
      label: my ? "သိမ်းထားသောလယ်ကွင်းများ" : "Saved fields",
      icon: MapPinned,
      active: pathname === "/farms",
    },
  ];
  return (
    <nav className="process-navigation" aria-label={my ? "လယ်ကွင်းအဆင့်များ" : "Field workflow"}>
      {items.map(({ path, label, icon: Icon, active }) => (
        <Button key={path} variant={active ? "secondary" : "ghost"} asChild>
          <Link to={path}>
            <Icon size={16} aria-hidden="true" />
            {label}
          </Link>
        </Button>
      ))}
    </nav>
  );
}
