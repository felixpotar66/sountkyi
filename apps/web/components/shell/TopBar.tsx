"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Info, Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Search,
  Settings,
  Sparkles,
  Sun,
} from "lucide-react";
import { BrandMark } from "./BrandMark";
import { ModeSwitch } from "./ModeSwitch";
import { SystemModeBadge } from "./SystemModeBadge";
import { IconButton } from "@/components/ui/IconButton";
import { Kbd } from "@/components/ui/Kbd";
import { Segmented } from "@/components/ui/Segmented";
import {
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownLabel,
  DropdownSeparator,
  DropdownTrigger,
} from "@/components/ui/DropdownMenu";
import { Tip } from "@/components/ui/Tooltip";
import { usePrefs, type UiScale } from "@/stores/prefs";
import { useUI } from "@/stores/ui";
import { Item } from "@radix-ui/react-dropdown-menu";
import { NAV_ITEMS, navItemForPath } from "@/lib/nav";
import { useT } from "@/lib/i18n";
import { resetWorkspace } from "@/lib/storage";

const SCALES: { value: UiScale; labelKey: "shell.uiScale.standard" | "shell.uiScale.large" | "shell.uiScale.xl"; pct: string }[] = [
  { value: 1, labelKey: "shell.uiScale.standard", pct: "100%" },
  { value: 1.15, labelKey: "shell.uiScale.large", pct: "115%" },
  { value: 1.3, labelKey: "shell.uiScale.xl", pct: "130%" },
];

export function TopBar() {
  const t = useT();
  const pathname = usePathname();
  const navExpanded = usePrefs((s) => s.navExpanded);
  const toggleNav = usePrefs((s) => s.toggleNav);
  const theme = usePrefs((s) => s.theme);
  const toggleTheme = usePrefs((s) => s.toggleTheme);
  const locale = usePrefs((s) => s.locale);
  const setLocale = usePrefs((s) => s.setLocale);
  const uiScale = usePrefs((s) => s.uiScale);
  const setUiScale = usePrefs((s) => s.setUiScale);
  const setCommandOpen = useUI((s) => s.setCommandOpen);
  const setAboutOpen = useUI((s) => s.setAboutOpen);
  const setAnalystOpen = useUI((s) => s.setAnalystOpen);
  const pushToast = useUI((s) => s.pushToast);

  const current = navItemForPath(pathname);
  const pageLabel = current ? t(current.key) : t("app.workspace");

  return (
    <header className="studio-bar relative z-30 flex shrink-0 items-center border-b border-line bg-panel">
      <Dropdown>
        <DropdownTrigger asChild>
          <button className="p-2 md:hidden" aria-label={t("shell.expandNav")}><Menu size={20}/></button>
        </DropdownTrigger>
        <DropdownContent align="start" className="max-h-[80dvh] overflow-y-auto">
          {NAV_ITEMS.map(({icon: Icon,key,href}) => (
            <Item asChild key={href}>
              <Link href={href} aria-current={pathname === href ? "page" : undefined} className="flex items-center gap-3 rounded-md px-3 py-3 text-sm data-[highlighted]:bg-panel-3 aria-[current=page]:text-accent">
                <Icon size={18}/>{t(key)}
              </Link>
            </Item>
          ))}
        </DropdownContent>
      </Dropdown>
      <div className="studio-brand" data-expanded={navExpanded}>
        <Link href="/overview" className="flex items-center gap-2.5" aria-label={t("app.name")} title={t("app.tagline")}>
          <BrandMark size={35} />
          <strong>{t("app.name")}</strong>
        </Link>
      </div>
      <IconButton
        label={navExpanded ? t("shell.collapseNav") : t("shell.expandNav")}
        tip={navExpanded ? t("shell.collapseNav") : t("shell.expandNav")}
        onClick={toggleNav}
        className="nav-toggle hidden md:inline-flex"
      >
        {navExpanded ? <PanelLeftClose size={17} /> : <PanelLeftOpen size={17} />}
      </IconButton>

      <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1.5 text-xs lg:flex">
        <span className="text-faint">{t("app.workspace")}</span>
        <span className="text-faint/70" aria-hidden>
          /
        </span>
        <span className="truncate font-medium text-ink">{pageLabel}</span>
      </nav>

      <div className="flex flex-1 min-w-0 justify-center px-2">
        <button
          type="button"
          onClick={() => setCommandOpen(true)}
          className="hidden h-10 min-w-0 w-full max-w-lg items-center gap-2.5 rounded-md border border-line bg-panel-2 px-3 text-left text-xs text-muted transition-colors hover:border-line-strong hover:text-ink md:flex"
          aria-label={t("shell.search")}
        >
          <Search size={14} className="shrink-0 text-faint" />
          <span className="hidden flex-1 truncate xl:inline">{t("shell.search")}</span>
          <span className="flex-1 truncate xl:hidden">{t("shell.search.short")}</span>
          <Kbd>Ctrl K</Kbd>
        </button>
        <IconButton label={t("shell.search.short")} tip={t("shell.command.hint")} onClick={() => setCommandOpen(true)} className="md:hidden">
          <Search size={17} />
        </IconButton>
      </div>

      <div className="flex items-center gap-1.5">
        <div className="hidden lg:flex">
          <SystemModeBadge />
        </div>
        <ModeSwitch current="pro" locale={locale} />
        <button
          type="button"
          onClick={() => setAnalystOpen(true)}
          className="inline-flex h-9 items-center gap-2 rounded-md bg-accent px-3 text-[0.8125rem] font-semibold text-accent-ink transition-[filter] hover:brightness-110"
          aria-label={t("nav.analyst")}
        >
          <Sparkles size={14} />
          <span className="hidden sm:inline">{t("nav.analyst")}</span>
        </button>
        <div className="mx-1 hidden h-6 w-px bg-line lg:block" aria-hidden />
        <Segmented
          ariaLabel="Language"
          size="sm"
          value={locale}
          onChange={(v) => setLocale(v)}
          options={[
            { value: "en", label: t("shell.lang.en"), title: "English" },
            { value: "my", label: t("shell.lang.my"), title: "မြန်မာဘာသာ" },
          ]}
        />
        <Tip label={theme === "dark" ? t("shell.theme.toLight") : t("shell.theme.toDark")}>
          <IconButton
            label={theme === "dark" ? t("shell.theme.toLight") : t("shell.theme.toDark")}
            onClick={toggleTheme}
          >
            {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
          </IconButton>
        </Tip>

        <Dropdown>
          <DropdownTrigger asChild>
            <button
              type="button"
              aria-label={t("nav.settings")}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-transparent text-muted transition-colors hover:bg-panel-2 hover:text-ink"
            >
              <Settings size={17} />
            </button>
          </DropdownTrigger>
          <DropdownContent align="end" className="w-60">
            <DropdownLabel>{t("shell.uiScale")}</DropdownLabel>
            {SCALES.map((s) => (
              <DropdownItem key={s.value} checked={uiScale === s.value} onSelect={() => setUiScale(s.value)} icon={<span className="telemetry text-[10px]">{s.pct}</span>}>
                {t(s.labelKey)}
              </DropdownItem>
            ))}
            <DropdownSeparator />
            <DropdownItem icon={<Info size={14} />} onSelect={() => setAboutOpen(true)}>
              {t("shell.about")}
            </DropdownItem>
            <DropdownItem
              icon={<RotateCcw size={14} />}
              danger
              onSelect={() => {
                resetWorkspace({ keepPrefs: true });
                pushToast({ title: t("shell.reset.done"), tone: "info" });
              }}
            >
              {t("shell.reset")}
            </DropdownItem>
          </DropdownContent>
        </Dropdown>
      </div>
    </header>
  );
}
