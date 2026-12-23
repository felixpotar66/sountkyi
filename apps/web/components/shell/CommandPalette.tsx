"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { CornerDownLeft, Search } from "lucide-react";
import { Kbd } from "@/components/ui/Kbd";
import { cn } from "@/lib/utils";
import { NAV_ITEMS } from "@/lib/nav";
import { usePublicJson } from "@/lib/data/hooks";
import { placeId } from "@/lib/data/places";
import type { NationalPredictions, RegionIndexFile } from "@/lib/data/types";
import { useUI } from "@/stores/ui";
import { useLocale, useT } from "@/lib/i18n";

type GroupKey = "shell.search.pages" | "shell.search.datasets" | "shell.search.regions" | "districts";

interface CmdItem {
  id: string;
  group: GroupKey;
  label: string;
  sub: string;
  href: string;
  haystack: string;
}

const GROUP_ORDER: GroupKey[] = ["shell.search.pages", "shell.search.regions", "districts", "shell.search.datasets"];

export function CommandPalette() {
  const t = useT();
  const locale = useLocale();
  const my = locale === "my";
  const router = useRouter();
  const open = useUI((s) => s.commandOpen);
  const setOpen = useUI((s) => s.setCommandOpen);
  const toggleCommand = useUI((s) => s.toggleCommand);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  const regionsQ = usePublicJson<RegionIndexFile>("/data/national/regions-index.json", { enabled: open });
  const predictionsQ = usePublicJson<NationalPredictions>("/data/national/predictions.json", { enabled: open });

  // global ⌘K / Ctrl+K
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        toggleCommand();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleCommand]);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActive(0);
  }, [open]);

  const allItems = useMemo<CmdItem[]>(() => {
    const items: CmdItem[] = [];
    const regions = regionsQ.data?.regions ?? [];
    const regionMap = new Map(
      [...regions, { id: "naypyitaw", name: "Nay Pyi Taw", name_my: "နေပြည်တော်" }].map((r) => [r.id, r]),
    );
    const pred = predictionsQ.data;
    const hazardLabels = new Map(
      (pred?.hazards ?? []).map((h) => [h.id, my ? h.label_my || h.label : h.label]),
    );

    for (const n of NAV_ITEMS) {
      const label = t(n.key);
      items.push({
        id: `page-${n.href}`,
        group: "shell.search.pages",
        label,
        sub: t("app.workspace"),
        href: n.href,
        haystack:
          `${label} ${n.key} ${n.href} ${n.href === "/overview" ? "overview home dashboard" : ""}`.toLowerCase(),
      });
    }
    for (const [name, provider] of [
      ["River levels", "DMH"],
      ["Government announcements", "DMH · MOI"],
      ["VIIRS · Flood & NDVI", "NASA GIBS"],
      ["Market prices", "WFP"],
      ["Rainfall", "ERA5 · Open-Meteo"],
    ]) {
      items.push({
        id: "ds-" + name,
        label: name,
        sub: provider,
        group: "shell.search.datasets",
        href: "/data",
        haystack: (name + " " + provider).toLowerCase(),
      });
    }
    for (const r of [...regions, { id: "naypyitaw", name: "Nay Pyi Taw", name_my: "နေပြည်တော်" }]) {
      const label = my && r.name_my ? `${r.name_my} · ${r.name}` : r.name;
      items.push({
        id: `region-${r.id}`,
        group: "shell.search.regions",
        label,
        sub: my && r.name_my ? r.name : r.name_my || t("shell.search.regions"),
        href: `/overview?region=${r.id}`,
        haystack: `${r.name} ${r.name_my} region state ${r.id}`.toLowerCase(),
      });
    }
    for (const d of pred?.districts ?? []) {
      const pid = placeId(d);
      const reg = regionMap.get(pid);
      const regLabel = reg ? (my && reg.name_my ? reg.name_my : reg.name) : pid;
      const topHz = hazardLabels.get(d.composite.top as never) ?? d.composite.top;
      items.push({
        id: `district-${d.id}`,
        group: "districts",
        label: d.name,
        sub: `${regLabel} · ${topHz} ${Math.round(d.composite.score)}/100 · CCI ${Math.round(d.crop.cci)}`,
        href: `/overview?district=${encodeURIComponent(d.id)}`,
        haystack: `${d.name} ${d.id} ${reg?.name ?? ""} ${reg?.name_my ?? ""} ${d.composite.top} district`.toLowerCase(),
      });
    }
    return items;
  }, [t, my, regionsQ.data, predictionsQ.data]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems;
    const terms = q.split(/\s+/);
    return allItems.filter((it) => terms.every((term) => it.haystack.includes(term)));
  }, [allItems, query]);

  const flat = useMemo(() => {
    const out: { item: CmdItem; index: number }[] = [];
    let idx = 0;
    for (const g of GROUP_ORDER) {
      for (const it of filtered) {
        if (it.group === g) out.push({ item: it, index: idx++ });
      }
    }
    return out;
  }, [filtered]);

  useEffect(() => {
    setActive(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const el = listRef.current?.querySelector<HTMLElement>(`[data-cmd-index="${active}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  const go = (item: CmdItem | undefined) => {
    if (!item) return;
    setOpen(false);
    router.push(item.href);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => (flat.length ? (a + 1) % flat.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => (flat.length ? (a - 1 + flat.length) % flat.length : 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      go(flat.find((f) => f.index === active)?.item);
    }
  };

  const groupTitle = (g: GroupKey) => (g === "districts" ? (my ? "ခရိုင်များ" : "Districts") : t(g));

  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="sk-overlay fixed inset-0 z-[100] animate-fade" />
        <DialogPrimitive.Content
          className="fixed left-1/2 top-[11vh] z-[101] w-[min(94vw,41rem)] -translate-x-1/2 overflow-hidden rounded-md border border-line bg-panel shadow-pop outline-none animate-fade-up"
          aria-describedby={undefined}
        >
          <DialogPrimitive.Title className="sr-only">{t("shell.search.short")}</DialogPrimitive.Title>
          <div className="flex h-[3.25rem] items-center gap-2.5 border-b border-line px-3.5 transition-colors focus-within:border-accent-line">
            <Search size={16} className="shrink-0 text-faint" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder={t("shell.search")}
              aria-label={t("shell.search")}
              className="h-full min-w-0 flex-1 bg-transparent text-sm text-ink outline-none focus-visible:outline-none placeholder:text-faint"
            />
            <Kbd>Esc</Kbd>
          </div>

          <div ref={listRef} className="scroll-area max-h-[56vh] py-1.5">
            {flat.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-muted">{t("shell.search.empty")}</p>
            ) : (
              GROUP_ORDER.map((g) => {
                const rows = flat.filter((f) => f.item.group === g);
                if (!rows.length) return null;
                return (
                  <div key={g} className="pb-1">
                    <p className="eyebrow px-3.5 pb-1 pt-2">{groupTitle(g)}</p>
                    {rows.map(({ item, index }) => {
                      const isActive = index === active;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          data-cmd-index={index}
                          onMouseMove={() => setActive(index)}
                          onClick={() => go(item)}
                          className={cn(
                            "flex w-full items-center gap-3 px-3.5 py-2 text-left transition-colors",
                            isActive ? "bg-panel-3" : "hover:bg-panel-2",
                          )}
                        >
                          <span
                            aria-hidden
                            className={cn(
                              "h-6 w-[3px] shrink-0 rounded-full",
                              isActive ? "bg-accent" : "bg-transparent",
                            )}
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[0.8125rem] font-medium text-ink">
                              {item.label}
                            </span>
                            <span className="mt-0.5 block truncate text-[0.6875rem] text-faint">
                              {item.sub}
                            </span>
                          </span>
                          {isActive ? (
                            <CornerDownLeft size={13} className="shrink-0 text-faint" aria-hidden />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                );
              })
            )}
          </div>
          <div className="flex items-center justify-between border-t border-line bg-panel-2 px-3.5 py-2 text-[0.6875rem] text-faint">
            <span className="telemetry">↑ ↓ · Enter · Esc</span>
            <span className="telemetry">SountKyi · Command</span>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
