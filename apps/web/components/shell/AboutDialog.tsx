"use client";

import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { useUI } from "@/stores/ui";
import { useT } from "@/lib/i18n";
import { dictionaries, type MessageKey } from "@/lib/i18n/dictionary";

export function AboutDialog({ localeOverride }: { localeOverride?: "en" | "my" }) {
  const t = useT();
  const dict = localeOverride ? dictionaries[localeOverride] : null;
  const tr = (key: MessageKey) => (dict ? dict[key] : t(key));
  const open = useUI((s) => s.aboutOpen);
  const setOpen = useUI((s) => s.setAboutOpen);

  return (
    <Modal
      open={open}
      onOpenChange={setOpen}
      title={tr("about.title")}
      description={tr("app.tagline")}
      className="max-w-xl"
      footer={
        <Button variant="secondary" onClick={() => setOpen(false)}>
          {tr("common.close")}
        </Button>
      }
    >
      <div className="space-y-3 text-[0.8125rem] leading-relaxed text-muted">
        <p>{tr("about.p1")}</p>
        <p>{tr("about.p2")}</p>
        <p>{tr("about.p3")}</p>
        <div className="rounded-md border border-line bg-panel-2 px-3 py-2.5 text-xs text-faint">
          {tr("about.contact")}
        </div>
      </div>
    </Modal>
  );
}
