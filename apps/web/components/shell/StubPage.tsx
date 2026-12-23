"use client";

import { Construction } from "lucide-react";
import { PageHeader } from "./PageHeader";
import { useT, type MessageKey } from "@/lib/i18n";
import { EmptyState } from "@/components/ui/Feedback";

export function StubPage({ titleKey, subtitleKey }: { titleKey: MessageKey; subtitleKey: MessageKey }) {
  const t = useT();
  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader eyebrow={`${t("app.workspace")} · ${t("app.name")}`} title={t(titleKey)} subtitle={t(subtitleKey)} />
      <div className="flex flex-1 items-center justify-center p-6">
        <div className="panel w-full max-w-lg">
          <EmptyState icon={<Construction size={18} />} title={t("common.comingSoon")} />
        </div>
      </div>
    </div>
  );
}
