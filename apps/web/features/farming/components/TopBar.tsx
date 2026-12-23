"use client";

import { ArrowLeft, Info, Moon, Settings, Sun } from "lucide-react";
import { Brand } from "./Brand";
import { Link } from "@/features/farming/navigation";
import { useI18n } from "../lib/useI18n";
import { usePrefs, type UiScale } from "@/stores/prefs";
import { useUI } from "@/stores/ui";
import { ModeSwitch } from "@/components/shell/ModeSwitch";
import { AboutDialog } from "@/components/shell/AboutDialog";
import { IconButton } from "@/components/ui/IconButton";
import { Segmented } from "@/components/ui/Segmented";
import {
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownLabel,
  DropdownSeparator,
  DropdownTrigger,
} from "@/components/ui/DropdownMenu";

const SCALES: { value: UiScale; pct: string; en: string; my: string }[] = [
  { value: 1, pct: "100%", en: "Standard", my: "ပုံမှန်" },
  { value: 1.15, pct: "115%", en: "Large", my: "ကြီး" },
  { value: 1.3, pct: "130%", en: "Extra large", my: "အလွန်ကြီး" },
];

const CHROME = {
  en: {
    language: "Language",
    toLight: "Switch to light theme",
    toDark: "Switch to dark theme",
    settings: "Settings",
    uiScale: "UI scale",
    about: "About the platform",
    back: "Back",
  },
  my: {
    language: "ဘာသာစကား",
    toLight: "အလင်းအရောင်သို့ ပြောင်းရန်",
    toDark: "အမှောင်အရောင်သို့ ပြောင်းရန်",
    settings: "ဆက်တင်များ",
    uiScale: "မျက်နှာပြင် အရွယ်အစား",
    about: "ပလက်ဖောင်း အကြောင်း",
    back: "နောက်သို့",
  },
} as const;

/**
 * Farmer workspace top bar. Same geometry, brand cell and control cluster as
 * the professional shell — rendered once by FarmerChrome for every route.
 */
export function TopBar({ backTo, backLabel }: { backTo?: string; backLabel?: string }) {
  const { language, setLanguage } = useI18n();
  const theme = usePrefs((s) => s.theme);
  const toggleTheme = usePrefs((s) => s.toggleTheme);
  const uiScale = usePrefs((s) => s.uiScale);
  const setUiScale = usePrefs((s) => s.setUiScale);
  const setAboutOpen = useUI((s) => s.setAboutOpen);
  const copy = CHROME[language];

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <div className="topbar-left">
            <Brand />
            {backTo ? (
              <Link
                to={backTo}
                className="topbar-back"
                aria-label={backLabel ?? copy.back}
                title={backLabel ?? copy.back}
              >
                <ArrowLeft aria-hidden="true" size={18} />
                <span>{backLabel ?? copy.back}</span>
              </Link>
            ) : null}
          </div>
          <div className="topbar-actions">
            <ModeSwitch current="farmer" locale={language} />
            <Segmented
              ariaLabel={copy.language}
              value={language}
              onChange={(v) => setLanguage(v)}
              options={[
                { value: "en", label: "EN", title: "English" },
                { value: "my", label: "မြန်မာ", title: "မြန်မာဘာသာ" },
              ]}
            />
            <IconButton
              label={theme === "dark" ? copy.toLight : copy.toDark}
              onClick={toggleTheme}
              className="!h-9 !w-9"
            >
              {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            </IconButton>
            <Dropdown>
              <DropdownTrigger asChild>
                <button
                  type="button"
                  aria-label={copy.settings}
                  title={copy.settings}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-transparent text-muted transition-colors hover:border-line hover:bg-panel-2 hover:text-ink"
                >
                  <Settings size={17} />
                </button>
              </DropdownTrigger>
              <DropdownContent align="end" className="w-60">
                <DropdownLabel>{copy.uiScale}</DropdownLabel>
                {SCALES.map((s) => (
                  <DropdownItem
                    key={s.value}
                    checked={uiScale === s.value}
                    onSelect={() => setUiScale(s.value)}
                    icon={<span className="telemetry text-[10px]">{s.pct}</span>}
                  >
                    {language === "my" ? s.my : s.en}
                  </DropdownItem>
                ))}
                <DropdownSeparator />
                <DropdownItem icon={<Info size={14} />} onSelect={() => setAboutOpen(true)}>
                  {copy.about}
                </DropdownItem>
              </DropdownContent>
            </Dropdown>
          </div>
        </div>
      </header>
      <AboutDialog localeOverride={language} />
    </>
  );
}

/** Kept for compatibility with older imports; farmer chrome now uses Segmented. */
export function LanguageToggle() {
  const { language, setLanguage } = useI18n();
  const copy = CHROME[language];
  return (
    <Segmented
      ariaLabel={copy.language}
      value={language}
      onChange={(v) => setLanguage(v)}
      options={[
        { value: "en", label: "EN", title: "English" },
        { value: "my", label: "မြန်မာ", title: "မြန်မာဘာသာ" },
      ]}
    />
  );
}
