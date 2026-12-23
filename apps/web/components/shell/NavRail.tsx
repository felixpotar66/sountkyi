"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { NAV_ITEMS, type NavItem } from "@/lib/nav";
import { usePrefs } from "@/stores/prefs";
import { useT } from "@/lib/i18n";
import { Tip } from "@/components/ui/Tooltip";

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(href + "/");
}

export function NavRail() {
  const t = useT();
  const pathname = usePathname();
  const expanded = usePrefs((s) => s.navExpanded);

  const groups: { key: "analyze" | "operate"; labelKey: "nav.group.analyze" | "nav.group.operate"; items: NavItem[] }[] = [
    { key: "analyze", labelKey: "nav.group.analyze", items: NAV_ITEMS.filter((n) => n.group === "analyze") },
    { key: "operate", labelKey: "nav.group.operate", items: NAV_ITEMS.filter((n) => n.group === "operate") },
  ];

  return (
    <nav
      aria-label="Primary"
      className={cn(
        "studio-nav relative z-20 hidden md:flex h-full shrink-0 flex-col border-r border-line bg-panel transition-[width] duration-200 ease-out",
        expanded ? "w-[13.5rem]" : "w-[4.5rem]",
      )}
    >
      <div className="scroll-area flex-1 px-3 py-6">
        {groups.map((g, gi) => (
          <div key={g.key} className={cn(gi > 0 && "mt-6 border-t border-line pt-6")}>
            {expanded ? (
              <p className="eyebrow px-2.5 pb-3">{t(g.labelKey)}</p>
            ) : (
              gi > 0 && <div className="sr-only">{t(g.labelKey)}</div>
            )}
            <ul className="flex flex-col gap-1">
              {g.items.map((item) => {
                const active = isActive(pathname, item.href);
                const label = t(item.key);
                const Icon = item.icon;
                const link = (
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    aria-label={label} title={label}
                    className={cn(
                      "group relative flex h-11 items-center gap-3 rounded-md text-sm font-medium outline-none transition-colors",
                      expanded ? "px-2.5" : "justify-center px-0",
                      active
                        ? "bg-accent-soft text-accent-strong"
                        : "text-muted hover:bg-panel-2 hover:text-ink focus-visible:bg-panel-2",
                    )}
                  >
                    <Icon size={19} strokeWidth={active ? 2.1 : 1.8} className="shrink-0" />
                    {expanded ? <span className="truncate">{label}</span> : null}
                  </Link>
                );
                return (
                  <li key={item.href}>
                    {expanded ? (
                      link
                    ) : (
                      <Tip label={label} side="right">
                        {link}
                      </Tip>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>

      {expanded ? (
        <div className="rail-signature">
          <svg viewBox="0 0 220 100" aria-hidden>
            {Array.from({length:16},(_,i)=><path key={i} transform={`translate(0 ${i*4})`} d={`M-10 33 Q30 ${70-i*2},85 25 T165 13 T235 5`} />)}
          </svg>
          <p>{t("app.tagline")}</p>
          <span>SountKyi · v0.1</span>
        </div>
      ) : null}
    </nav>
  );
}
