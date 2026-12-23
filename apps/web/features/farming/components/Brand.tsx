"use client";

import { BrandMark as SountKyiMark } from "@/components/shell/BrandMark";
import { Link } from "@/features/farming/navigation";
import { useI18n } from "../lib/useI18n";

/** Shared SountKyi brand mark + wordmark for the farmer workspace. */
export function BrandMark({ className = "" }: { className?: string }) {
  return <SountKyiMark size={32} className={className} />;
}

export function Brand() {
  const { t } = useI18n();
  return (
    <Link to="/" className="brand" aria-label={t("app.name")}>
      <BrandMark />
      <span className="brand-text">
        <span className="brand-word">SountKyi</span>
      </span>
    </Link>
  );
}
