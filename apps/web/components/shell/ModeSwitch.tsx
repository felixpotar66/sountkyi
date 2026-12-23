"use client";

import Link from "next/link";
import { ArrowLeftRight, Building2, Check, LayoutGrid, Tractor } from "lucide-react";
import {
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownLabel,
  DropdownSeparator,
  DropdownTrigger,
} from "@/components/ui/DropdownMenu";
import { cn } from "@/lib/utils";

type Mode = "pro" | "farmer";
type Locale = "en" | "my";

const COPY: Record<
  Locale,
  {
    pro: string;
    farmer: string;
    switchMode: string;
    choose: string;
    aria: string;
  }
> = {
  en: {
    pro: "Professional",
    farmer: "Farmer",
    switchMode: "Switch mode",
    choose: "SountKyi chooser",
    aria: "Switch workspace",
  },
  my: {
    pro: "ပညာရှင်",
    farmer: "စိုက်ပျိုးသူ",
    switchMode: "မုဒ်ပြောင်းရန်",
    choose: "SountKyi ရွေးချယ်ခန်း",
    aria: "အလုပ်ခွင် ပြောင်းရန်",
  },
};

/**
 * Shared workspace switcher used by the professional top bar and the farmer
 * shell. Both modes expose the same three destinations: the chooser at `/`,
 * the professional workspace and the farmer workspace.
 */
export function ModeSwitch({
  current,
  locale = "en",
  className,
}: {
  current: Mode;
  locale?: Locale;
  className?: string;
}) {
  const c = COPY[locale];
  const CurrentIcon = current === "pro" ? Building2 : Tractor;

  return (
    <Dropdown>
      <DropdownTrigger asChild>
        <button
          type="button"
          aria-label={`${c.aria}: ${current === "pro" ? c.pro : c.farmer}`}
          className={cn(
            "inline-flex h-9 items-center gap-2 rounded-md border border-line bg-panel-2 px-2.5 text-xs font-medium text-ink transition-colors hover:border-line-strong hover:bg-panel-3",
            className,
          )}
        >
          <CurrentIcon size={14} className="shrink-0 text-accent" aria-hidden />
          <span className="hidden sm:inline">{current === "pro" ? c.pro : c.farmer}</span>
          <ArrowLeftRight size={12} className="shrink-0 text-faint" aria-hidden />
        </button>
      </DropdownTrigger>
      <DropdownContent align="end" className="w-60">
        <DropdownLabel>{c.switchMode}</DropdownLabel>
        <DropdownItem asChild>
          <Link
            href="/farmer"
            className="flex cursor-pointer select-none items-center gap-2 rounded-sm px-2 py-1.5 text-[0.8125rem] text-ink outline-none transition-colors data-[highlighted]:bg-panel-3"
          >
            <span className="flex h-4 w-4 items-center justify-center text-muted">
              <Tractor size={15} />
            </span>
            <span className="flex-1">{c.farmer}</span>
            {current === "farmer" ? <Check size={14} className="text-accent-strong" /> : null}
          </Link>
        </DropdownItem>
        <DropdownItem asChild>
          <Link
            href="/overview"
            className="flex cursor-pointer select-none items-center gap-2 rounded-sm px-2 py-1.5 text-[0.8125rem] text-ink outline-none transition-colors data-[highlighted]:bg-panel-3"
          >
            <span className="flex h-4 w-4 items-center justify-center text-muted">
              <Building2 size={15} />
            </span>
            <span className="flex-1">{c.pro}</span>
            {current === "pro" ? <Check size={14} className="text-accent-strong" /> : null}
          </Link>
        </DropdownItem>
        <DropdownSeparator />
        <DropdownItem asChild>
          <Link
            href="/"
            className="flex cursor-pointer select-none items-center gap-2 rounded-sm px-2 py-1.5 text-[0.8125rem] text-ink outline-none transition-colors data-[highlighted]:bg-panel-3"
          >
            <span className="flex h-4 w-4 items-center justify-center text-muted">
              <LayoutGrid size={15} />
            </span>
            <span className="flex-1">{c.choose}</span>
          </Link>
        </DropdownItem>
      </DropdownContent>
    </Dropdown>
  );
}
