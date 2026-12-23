import { ExternalLink, Leaf } from "lucide-react";
import { FOOTER_SOURCE_LINKS } from "../data/sources";
import { useI18n } from "../lib/useI18n";

export function PageFooter({ compact = false }: { compact?: boolean }) {
  const { t } = useI18n();
  return (
    <footer className={`site-footer ${compact ? "site-footer--compact" : ""}`}>
      <div className="site-footer-inner">
        <div className="footer-brand">
          <Leaf size={18} aria-hidden="true" />
          <span>{t("welcome.orbitaLine")}</span>
        </div>
        <div className="footer-links" aria-label={t("rotation.evidenceSources")}>
          {FOOTER_SOURCE_LINKS.map((link) => (
            <a key={link.url} href={link.url} target="_blank" rel="noreferrer noopener">
              {link.label}
              <ExternalLink size={12} aria-hidden="true" />
            </a>
          ))}
        </div>
        <p className="footer-copy">{t("footer.sources")}</p>
        <p className="footer-meta">
          {t("footer.privacy")}
        </p>
      </div>
    </footer>
  );
}
