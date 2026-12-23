import { AlertTriangle, CheckCircle2, CircleHelp, Clock3, Info, Sprout } from "lucide-react";
import type { NoteRef, TagRef, TimingStatus } from "../types";
import { useI18n } from "../lib/useI18n";

export function NoteList({
  notes,
  tone = "info",
  compact = false,
}: {
  notes: NoteRef[];
  tone?: "reason" | "caution" | "gap" | "info";
  compact?: boolean;
}) {
  const { noteText } = useI18n();
  if (notes.length === 0) return null;
  const Icon =
    tone === "caution"
      ? AlertTriangle
      : tone === "gap"
        ? CircleHelp
        : tone === "reason"
          ? Sprout
          : Info;
  return (
    <ul className={`note-list note-list--${tone} ${compact ? "note-list--compact" : ""}`}>
      {notes.map((note, index) => (
        <li key={`${note.key}-${index}`} className="note-item">
          <Icon size={compact ? 16 : 18} aria-hidden="true" className="note-icon" />
          <span>{noteText(note)}</span>
        </li>
      ))}
    </ul>
  );
}

export function Tags({ tags }: { tags: TagRef[] }) {
  const { t } = useI18n();
  if (tags.length === 0) return null;
  return (
    <div className="tag-row">
      {tags
        .filter((tag, i, all) => all.findIndex((other) => other.key === tag.key) === i)
        .map((tag) => (
          <span key={tag.key} className={`tag tag--${tag.key.replace("tag.", "")}`}>
            {t(tag.key)}
          </span>
        ))}
    </div>
  );
}

export function TimingBadge({ status, short = false }: { status: TimingStatus; short?: boolean }) {
  const { t } = useI18n();
  const Icon =
    status === "fit"
      ? CheckCircle2
      : status === "conflict"
        ? AlertTriangle
        : status === "check"
          ? Clock3
          : CircleHelp;
  return (
    <span className={`timing-badge timing-badge--${status}`}>
      <Icon size={16} aria-hidden="true" />
      <span>
        {t(
          short
            ? `tag.${status === "fit" ? "timingFit" : status === "conflict" ? "timingConflict" : status === "unavailable" ? "timingReview" : "timingCheck"}`
            : `timing.${status}`,
        )}
      </span>
    </span>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  subtitle,
  action,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="section-heading">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h2>{title}</h2>
        {subtitle && <p className="section-subtitle">{subtitle}</p>}
      </div>
      {action && <div className="section-action">{action}</div>}
    </div>
  );
}

export function EmptyState({
  title,
  body,
  action,
  icon,
}: {
  title: string;
  body: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
}) {
  return (
    <div className="empty-state">
      <div className="empty-icon" aria-hidden="true">
        {icon ?? <CircleHelp size={28} />}
      </div>
      <h3>{title}</h3>
      <p>{body}</p>
      {action && <div className="empty-action">{action}</div>}
    </div>
  );
}

export function InlineNotice({
  tone = "info",
  title,
  children,
}: {
  tone?: "info" | "warning" | "success";
  title?: string;
  children: React.ReactNode;
}) {
  const Icon = tone === "warning" ? AlertTriangle : tone === "success" ? CheckCircle2 : Info;
  return (
    <div className={`inline-notice inline-notice--${tone}`}>
      <Icon size={20} aria-hidden="true" />
      <div>
        {title && <strong>{title}</strong>}
        <div className="inline-notice-body">{children}</div>
      </div>
    </div>
  );
}
