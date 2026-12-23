"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Download, FileText, Printer, RefreshCw } from "lucide-react";
import { PageHeader } from "@/components/shell/PageHeader";
import { BrandMark } from "@/components/shell/BrandMark";
import { Badge, DataModeBadge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState, Skeleton } from "@/components/ui/Feedback";
import { Switch } from "@/components/ui/Slider";
import { usePublicJson } from "@/lib/data/hooks";
import { useInvestigations } from "@/lib/investigations";
import { useReviews } from "@/lib/review";
import { useT, useLocale } from "@/lib/i18n";
import { useUI } from "@/stores/ui";
import { cn, fmtInt, fmtNum, fmtSigned } from "@/lib/utils";
import type { AgriCase, Finding, FloodCase, Investigation } from "@/lib/data/types";

function fmtVal(f: Finding): string {
  if (f.value === null || f.value === undefined) return "—";
  if (f.unit === "NDVI") return fmtSigned(f.value, 3);
  if (f.unit === "%") return `${fmtNum(f.value, 1)}%`;
  if (f.unit === "ha") return `${fmtInt(f.value)} ha`;
  return fmtNum(f.value, 2);
}

function csvCell(v: unknown): string {
  const s = v === null || v === undefined ? "" : String(v);
  return `"${s.replaceAll('"', '""')}"`;
}

const STATUS_TONE: Record<string, BadgeTone> = { draft: "neutral", in_review: "hazard", reviewed: "ok" };

export function ReportsClient() {
  const t = useT();
  const locale = useLocale();
  const searchParams = useSearchParams();
  const pushToast = useUI((s) => s.pushToast);

  const seedsQ = usePublicJson<Investigation[]>("/data/investigations.json");
  const floodQ = usePublicJson<FloodCase>("/data/flood-bago/case.json");
  const agriQ = usePublicJson<AgriCase>("/data/agri-magway/case.json");
  const seeds = useMemo(() => seedsQ.data ?? [], [seedsQ.data]);
  const { list, loaded } = useInvestigations(seeds);
  const { reviews } = useReviews();

  const [sourceKey, setSourceKey] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [reviewer, setReviewer] = useState("");
  const [includeMap, setIncludeMap] = useState(true);
  const [includeEvidence, setIncludeEvidence] = useState(true);
  const [includeLimitations, setIncludeLimitations] = useState(true);

  const sp = searchParams.toString();
  const flood = floodQ.data;
  const agri = agriQ.data;

  useEffect(() => {
    if (!loaded || !flood || !agri || seedsQ.isLoading) return;
    const invParam = searchParams.get("inv");
    const caseParam = searchParams.get("case");
    setSourceKey((cur) => {
      if (invParam && list.some((i) => i.id === invParam)) return `inv:${invParam}`;
      if (caseParam && (caseParam === flood.id || caseParam === agri.id)) return `case:${caseParam}`;
      return cur ?? (list[0] ? `inv:${list[0].id}` : `case:${flood.id}`);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sp, loaded, seedsQ.isLoading, flood, agri, list]);

  const invSelected = sourceKey?.startsWith("inv:") ? list.find((i) => i.id === sourceKey.slice(4)) ?? null : null;
  const caseSelected: FloodCase | AgriCase | null = sourceKey?.startsWith("case:")
    ? agri && sourceKey.slice(5) === agri.id
      ? agri
      : flood ?? null
    : invSelected && agri && flood
      ? invSelected.case_id === agri.id
        ? agri
        : flood
      : null;
  const isFlood = caseSelected?.kind === "flood";

  // reset title when the source changes
  useEffect(() => {
    if (!caseSelected) return;
    setTitle(invSelected ? invSelected.title : locale === "my" ? caseSelected.title_my : caseSelected.title);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceKey]);

  const findings = useMemo<Finding[]>(() => {
    if (!caseSelected) return [];
    if (!invSelected) return caseSelected.findings;
    const ids = new Set(invSelected.findings.map((f) => f.id));
    return caseSelected.findings.filter((f) => ids.has(f.id));
  }, [caseSelected, invSelected]);

  const effectiveStatus = (f: Finding): "pending" | "reviewed" => (reviews[f.id] || f.review_status === "reviewed" ? "reviewed" : "pending");

  if (seedsQ.isLoading || floodQ.isLoading || agriQ.isLoading || !loaded || !flood || !agri) {
    return (
      <div className="flex h-full flex-col">
        <div className="border-b border-line px-6 py-5">
          <Skeleton className="h-3 w-40" />
          <Skeleton className="mt-3 h-6 w-48" />
          <Skeleton className="mt-2 h-3 w-96" />
        </div>
        <div className="grid flex-1 grid-cols-12 gap-4 p-6">
          <Skeleton className="col-span-4 h-[420px]" />
          <Skeleton className="col-span-8 h-[420px]" />
        </div>
      </div>
    );
  }
  if (seedsQ.isError || floodQ.isError || agriQ.isError) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="panel w-full max-w-md">
          <EmptyState
            icon={<FileText size={18} />}
            title={t("explore.loadError.title")}
            description={t("explore.loadError.body")}
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  void seedsQ.refetch();
                  void floodQ.refetch();
                  void agriQ.refetch();
                }}
              >
                <RefreshCw size={13} />
                {t("common.retry")}
              </Button>
            }
          />
        </div>
      </div>
    );
  }

  const exportCsv = () => {
    if (!caseSelected) return;
    const header = ["finding_id", "title", "value", "unit", "data_kind", "review_status", "method", "limitations", "evidence_ids"];
    const rows = findings.map((f) => [f.id, f.title, f.value ?? "", f.unit, f.data_kind, effectiveStatus(f), f.method, f.limitations, f.evidence_ids.join("|")]);
    const csv = "\uFEFF" + [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sountkyi-findings-${caseSelected.id}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    pushToast({ title: t("reports.csv.done"), tone: "ok" });
  };

  const overlays = caseSelected
    ? isFlood
      ? { base: (caseSelected as FloodCase).overlays.s2, layers: [(caseSelected as FloodCase).overlays.flood_mask, (caseSelected as FloodCase).overlays.exposure_mask] }
      : { base: (caseSelected as AgriCase).overlays.truecolor_dry, layers: [(caseSelected as AgriCase).overlays.anomaly_dry] }
    : null;

  const figureCaption = isFlood
    ? "Bago AOI (Taungoo–Oktwin Sittaung floodplain). Base: Sentinel-2 L2A true-colour mosaic, 8 Oct 2024 (Copernicus). Overlays: FloodUNet v1 flood extent (blue) and flooded ESA WorldCover cropland (amber) detected between Sentinel-1 RTC passes on 4 and 16 Sep 2024. Areas on the 10 m EPSG:32646 grid."
    : "Magway–Minbu–Yenangyaung dry-zone corridor. Base: Sentinel-2 L2A true colour, 15 Mar 2026. Overlay: NDVI anomaly versus the 2024–2025 March baseline on cropland pixels (red/amber = negative, green = positive, grey = near baseline). 20 m analysis grid.";

  const statusText = invSelected ? t((`inv.status.${invSelected.status}`) as "inv.status.draft") : null;
  const displayTitle = title.trim() || (invSelected ? invSelected.title : caseSelected ? (locale === "my" ? caseSelected.title_my : caseSelected.title) : "");

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="no-print">
        <PageHeader
          eyebrow={
            <>
              <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden />
              {t("app.workspace")} · {t("nav.reports")}
            </>
          }
          title={t("page.reports.title")}
          subtitle={t("page.reports.subtitle")}
          actions={<>
              <DataModeBadge mode="cached" />
                <Button variant="secondary" onClick={exportCsv} disabled={!caseSelected}>
                  <Download size={14} />
                  {t("reports.csv")}
                </Button>
                <Button variant="primary" onClick={() => window.print()} disabled={!caseSelected}>
                  <Printer size={14} />
                  {t("reports.print")}
                </Button>
            </>}
        />
      </div>

      <div className="scroll-area min-h-0 flex-1 px-5 py-4 lg:px-6 print:overflow-visible">
        <div className="report-grid mx-auto grid max-w-[1500px] grid-cols-1 gap-4 xl:grid-cols-12">
          {/* controls */}
          <aside className="no-print flex flex-col gap-4 xl:col-span-4">
            <div className="panel px-4 py-3.5">
              <p className="text-base font-semibold">{t("reports.source")}</p>
              <p className="mt-2 text-[0.625rem] font-semibold uppercase tracking-[0.06em] text-faint">{t("reports.source.inv")}</p>
              <div className="mt-1.5 flex flex-col gap-1.5">
                {list.length === 0 ? <p className="text-[0.6875rem] text-faint">{t("overview.recent.empty")}</p> : null}
                {list.map((inv) => {
                  const key = `inv:${inv.id}`;
                  const active = sourceKey === key;
                  return (
                    <label
                      key={inv.id}
                      data-source={inv.kind}
                      className={cn(
                        "flex cursor-pointer items-start gap-2.5 rounded-md border px-3 py-2 text-xs transition-colors",
                        active ? "border-accent-line bg-accent-soft/50" : "border-line bg-panel-2 hover:border-line-strong",
                      )}
                    >
                      <input type="radio" name="report-source" className="mt-0.5 accent-[var(--accent)]" checked={active} onChange={() => setSourceKey(key)} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[0.6875rem] font-medium leading-snug text-ink">{inv.title}</span>
                        <span className="mt-1 flex items-center gap-1.5">
                          <Badge tone={inv.kind === "flood" ? "water" : "agri"} mono className="!px-1 !text-[0.5625rem]">
                            {inv.kind === "flood" ? "FLOOD" : "AGRI"}
                          </Badge>
                          <Badge tone={STATUS_TONE[inv.status]} dot className="!px-1 !text-[0.5625rem]">
                            {t((`inv.status.${inv.status}`) as "inv.status.draft")}
                          </Badge>
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
              <p className="mt-3 text-[0.625rem] font-semibold uppercase tracking-[0.06em] text-faint">{t("reports.source.case")}</p>
              <div className="mt-1.5 flex flex-col gap-1.5">
                {[flood, agri].map((c) => {
                  const key = `case:${c.id}`;
                  const active = sourceKey === key;
                  return (
                    <label
                      key={c.id}
                      data-source={c.kind}
                      className={cn(
                        "flex cursor-pointer items-start gap-2.5 rounded-md border px-3 py-2 text-xs transition-colors",
                        active ? "border-accent-line bg-accent-soft/50" : "border-line bg-panel-2 hover:border-line-strong",
                      )}
                    >
                      <input type="radio" name="report-source" className="mt-0.5 accent-[var(--accent)]" checked={active} onChange={() => setSourceKey(key)} />
                      <span className="min-w-0 flex-1 text-[0.6875rem] font-medium leading-snug text-ink">{locale === "my" ? c.title_my : c.title}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="panel flex flex-col gap-3 px-4 py-3.5">
              <p className="text-base font-semibold">{t("reports.options")}</p>
              <div>
                <label htmlFor="rep-title" className="text-[0.625rem] font-medium text-faint">
                  {t("reports.opt.title")}
                </label>
                <textarea rows={2}
                  id="rep-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="mt-1 min-h-14 py-2 w-full resize-y rounded-sm border border-line bg-panel-2 px-2.5 text-xs text-ink outline-none focus:border-accent"
                />
              </div>
              <div>
                <label htmlFor="rep-reviewer" className="text-[0.625rem] font-medium text-faint">
                  {t("reports.opt.reviewer")}
                </label>
                <input
                  id="rep-reviewer"
                  value={reviewer}
                  onChange={(e) => setReviewer(e.target.value)}
                  placeholder={t("reports.opt.reviewerPlaceholder")}
                  className="mt-1 h-9 w-full rounded-sm border border-line bg-panel-2 px-2.5 text-xs text-ink outline-none placeholder:text-faint focus:border-accent"
                />
              </div>
              <div className="flex items-center justify-between gap-2 text-xs text-ink">
                <span>{t("reports.opt.map")}</span>
                <Switch checked={includeMap} onCheckedChange={setIncludeMap} ariaLabel={t("reports.opt.map")} />
              </div>
              <div className="flex items-center justify-between gap-2 text-xs text-ink">
                <span>{t("reports.opt.evidence")}</span>
                <Switch checked={includeEvidence} onCheckedChange={setIncludeEvidence} ariaLabel={t("reports.opt.evidence")} />
              </div>
              <div className="flex items-center justify-between gap-2 text-xs text-ink">
                <span>{t("reports.opt.limitations")}</span>
                <Switch checked={includeLimitations} onCheckedChange={setIncludeLimitations} ariaLabel={t("reports.opt.limitations")} />
              </div>
              <div className="flex flex-col gap-2 border-t border-line pt-3">
                <p className="text-[0.625rem] leading-relaxed text-faint">{t("reports.printNote")}</p>
              </div>
            </div>
          </aside>

          {/* report preview (paper) */}
          <div className="min-w-0 xl:col-span-8">
            {!caseSelected || !overlays ? (
              <div className="panel">
                <EmptyState icon={<FileText size={18} />} title={t("reports.empty")} />
              </div>
            ) : (
              <article className="report-page mx-auto w-full max-w-[840px] rounded-md bg-white px-8 py-8 text-[#0f172a] shadow-pop" style={{ printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" }}>
                {/* letterhead */}
                <div className="flex items-start justify-between gap-4 border-b-2 border-slate-800 pb-4">
                  <div className="flex items-center gap-2.5">
                    <BrandMark size={30} />
                    <div>
                      <p className="text-[15px] font-bold tracking-[0.04em] text-slate-900">SOUNTKYI</p>
                      <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-slate-500">Earth Intelligence for Myanmar</p>
                    </div>
                  </div>
                  <div className="text-right text-[10px] leading-relaxed text-slate-500">
                    <p className="font-semibold uppercase tracking-[0.1em] text-slate-700">Decision-support report</p>
                    <p>
                      {t("reports.prepared")}: {new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}
                    </p>
                    <p className="font-mono">{caseSelected.id}</p>
                  </div>
                </div>

                {/* title block */}
                <h1 className="mt-5 text-[21px] font-bold leading-tight tracking-[-0.01em] text-slate-900">{displayTitle}</h1>
                <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-600">
                  <span className="font-medium text-slate-800">{caseSelected.aoi.name}</span>
                  <span>·</span>
                  <span>{fmtInt(caseSelected.aoi.area_km2)} km² AOI · {caseSelected.aoi.resolution_m} m grid · {caseSelected.aoi.crs_analysis}</span>
                  {statusText ? (
                    <>
                      <span>·</span>
                      <span className="rounded-sm border border-slate-300 bg-slate-100 px-1.5 py-0.5 font-medium text-slate-700">{t("reports.status")}: {statusText}</span>
                    </>
                  ) : null}
                </p>
                <p className="mt-1 text-[11px] text-slate-600">
                  {reviewer.trim() ? (
                    <>
                      <span className="font-medium text-slate-800">Reviewer:</span> {reviewer.trim()}
                    </>
                  ) : (
                    <span>Reviewer: ____________________________________</span>
                  )}
                </p>

                {/* executive summary */}
                <section className="mt-6">
                  <h2 className="border-b border-slate-300 pb-1 text-[12px] font-bold uppercase tracking-[0.08em] text-slate-800">{t("reports.execSummary")}</h2>
                  <p className="mt-2.5 text-[12px] leading-relaxed text-slate-700">{caseSelected.summary}</p>
                  {invSelected?.notes ? (
                    <div className="mt-3 border-l-2 border-slate-400 bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-700">
                      <span className="font-semibold text-slate-900">{t("inv.notes")}:</span> {invSelected.notes}
                    </div>
                  ) : null}
                </section>

                {/* key figures */}
                <section className="mt-6">
                  <h2 className="border-b border-slate-300 pb-1 text-[12px] font-bold uppercase tracking-[0.08em] text-slate-800">{t("reports.keyFigures")}</h2>
                  <table className="mt-2.5 w-full border-collapse text-left text-[11px]">
                    <thead>
                      <tr className="border-b border-slate-300 text-[9.5px] uppercase tracking-[0.06em] text-slate-500">
                        <th className="py-1.5 pr-2 font-semibold">Finding</th>
                        <th className="px-2 py-1.5 text-right font-semibold">Value</th>
                        <th className="px-2 py-1.5 font-semibold">Kind</th>
                        <th className="py-1.5 pl-2 text-right font-semibold">Review</th>
                      </tr>
                    </thead>
                    <tbody>
                      {findings.map((f) => (
                        <tr key={f.id} className="border-b border-slate-200 align-top">
                          <td className="py-2 pr-2">
                            <p className="font-medium leading-snug text-slate-900">{f.title}</p>
                            <p className="mt-0.5 text-[10px] leading-relaxed text-slate-500">{f.method}</p>
                          </td>
                          <td className="whitespace-nowrap px-2 py-2 text-right font-mono text-[12px] font-semibold text-slate-900">{fmtVal(f)}</td>
                          <td className="px-2 py-2 text-[10px] capitalize text-slate-600">{f.data_kind}</td>
                          <td className="py-2 pl-2 text-right">
                            <span
                              className={cn(
                                "inline-block whitespace-nowrap rounded-sm border px-1.5 py-0.5 text-[9.5px] font-semibold",
                                effectiveStatus(f) === "reviewed" ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-amber-300 bg-amber-50 text-amber-800",
                              )}
                            >
                              {effectiveStatus(f) === "reviewed" ? t("common.reviewed") : t("common.pendingShort")}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>

                {/* map snapshot */}
                {includeMap ? (
                  <section className="mt-6 break-inside-avoid">
                    <h2 className="border-b border-slate-300 pb-1 text-[12px] font-bold uppercase tracking-[0.08em] text-slate-800">
                      {t("reports.figure")} 1 — {isFlood ? "Detected flood extent & cropland exposure" : "Cropland NDVI anomaly, March 2026"}
                    </h2>
                    <figure className="mt-2.5">
                      <div className="relative overflow-hidden rounded-sm border border-slate-300 bg-slate-900">
                        <img src={overlays.base} alt="" className="block h-auto w-full" />
                        {overlays.layers.map((src, i) => (
                          <img key={src} src={src} alt="" className="absolute inset-0 h-full w-full object-fill" style={{ zIndex: i + 1 }} />
                        ))}
                        <span className="absolute bottom-1.5 left-2 z-10 rounded-sm bg-black/70 px-1.5 py-0.5 font-mono text-[8.5px] font-semibold tracking-[0.04em] text-amber-300">
                          SATELLITE-DERIVED SCREENING OUTPUT · NOT FOR NAVIGATION
                        </span>
                      </div>
                      <figcaption className="mt-1.5 text-[10px] leading-relaxed text-slate-500">{figureCaption}</figcaption>
                    </figure>
                  </section>
                ) : null}

                {/* method */}
                <section className="mt-6">
                  <h2 className="border-b border-slate-300 pb-1 text-[12px] font-bold uppercase tracking-[0.08em] text-slate-800">{t("reports.method")}</h2>
                  {isFlood ? (
                    <p className="mt-2.5 text-[11px] leading-relaxed text-slate-700">
                      <span className="font-semibold">Model:</span> {(caseSelected as FloodCase).model.name} — compact U-Net trained on Sen1Floods11 v1.1 hand-labelled Sentinel-1 chips with an event-grouped holdout (Mekong & Spain test events). Held-out test: IoU {fmtNum((caseSelected as FloodCase).model.test_metrics?.iou ?? 0, 2)}, Dice{" "}
                      {fmtNum((caseSelected as FloodCase).model.test_metrics?.dice ?? 0, 2)}, precision {fmtNum((caseSelected as FloodCase).model.test_metrics?.precision ?? 0, 2)}, recall {fmtNum((caseSelected as FloodCase).model.test_metrics?.recall ?? 0, 2)}; probability threshold {(caseSelected as FloodCase).model.threshold.toFixed(2)}. Validated on held-out events and deployed nationwide for flood-extent detection.
                    </p>
                  ) : (
                    <p className="mt-2.5 text-[11px] leading-relaxed text-slate-700">
                      <span className="font-semibold">Method:</span> NDVI = (NIR − Red)/(NIR + Red) from Sentinel-2 L2A BOA reflectance; Sen2Cor SCL cloud/shadow mask; same-season pixel-wise mean baseline (March 2024 & 2025 for the dry-season comparison; November 2024 & 2025 for the post-monsoon comparison); statistics restricted to ESA WorldCover 2021 cropland. The anomaly map feeds the regional crop-condition index in the national model layer.
                    </p>
                  )}
                  <ol className="mt-2 flex list-decimal flex-col gap-1 pl-5 text-[10.5px] leading-relaxed text-slate-600 marker:text-slate-400">
                    {caseSelected.processing.pipeline.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ol>
                </section>

                {/* provenance */}
                {includeEvidence ? (
                  <section className="mt-6">
                    <h2 className="border-b border-slate-300 pb-1 text-[12px] font-bold uppercase tracking-[0.08em] text-slate-800">{t("reports.provenance")}</h2>
                    <table className="mt-2.5 w-full border-collapse text-left text-[10px]">
                      <thead>
                        <tr className="border-b border-slate-300 text-[9px] uppercase tracking-[0.06em] text-slate-500">
                          <th className="py-1.5 pr-2 font-semibold">Source</th>
                          <th className="px-2 py-1.5 font-semibold">Acquired / retrieved</th>
                          <th className="py-1.5 pl-2 font-semibold">Licence & attribution</th>
                        </tr>
                      </thead>
                      <tbody>
                        {caseSelected.sources.map((src) => (
                          <tr key={src.id} className="border-b border-slate-200 align-top">
                            <td className="py-2 pr-2">
                              <p className="font-medium leading-snug text-slate-900">{src.name}</p>
                              <p className="mt-0.5 text-[9px] leading-snug text-slate-500">{src.provider}</p>
                              <p className="mt-0.5 break-all font-mono text-[8.5px] leading-snug text-slate-400">{src.source_url}</p>
                            </td>
                            <td className="px-2 py-2 font-mono text-[9.5px] leading-relaxed text-slate-600">
                              {Array.isArray(src.acquired_at) ? src.acquired_at.join(" / ") : src.acquired_at ?? "—"}
                              <br />
                              <span className="text-slate-400">{src.retrieved_at ?? ""}</span>
                            </td>
                            <td className="py-2 pl-2 text-[9.5px] leading-relaxed text-slate-600">
                              {src.license}
                              <br />
                              <span className="text-slate-500">{src.attribution}</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </section>
                ) : null}

                {/* limitations + review box */}
                {includeLimitations ? (
                  <section className="mt-6 break-inside-avoid">
                    <h2 className="border-b border-slate-300 pb-1 text-[12px] font-bold uppercase tracking-[0.08em] text-slate-800">{t("common.limitations")}</h2>
                    <ul className="mt-2.5 flex list-disc flex-col gap-1.5 pl-5 text-[10.5px] leading-relaxed text-slate-600 marker:text-slate-400">
                      {caseSelected.limitations.map((l, i) => (
                        <li key={i}>{l}</li>
                      ))}
                    </ul>
                    <div className="mt-4 rounded-sm border-2 border-slate-800 bg-slate-50 px-3.5 py-3">
                      <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-slate-900">{t("reports.reviewBox")}</p>
                      <p className="mt-1.5 text-[10.5px] leading-relaxed text-slate-700">{t("reports.reviewBox.body")}</p>
                      <div className="mt-3 grid grid-cols-2 gap-4 text-[10px] text-slate-600">
                        <div className="border-b border-slate-400 pb-5">{t("reports.signoff")}:</div>
                        <div className="border-b border-slate-400 pb-5">Signature:</div>
                      </div>
                    </div>
                  </section>
                ) : null}

                {/* footer */}
                <footer className="mt-7 border-t border-slate-300 pt-2.5 text-[9px] leading-relaxed text-slate-400">
                  <p>
                    Generated by SountKyi v0.1 · {new Date().toISOString().slice(0, 19).replace("T", " ")} UTC · {t("reports.dataMode")} · {t("reports.disclaimerShort")}
                  </p>
                  <p className="mt-0.5">
                    Contains modified Copernicus Sentinel data 2024–2026 · ESA WorldCover 2021 (CC-BY 4.0) · NASA GIBS · Open-Meteo ERA5/ERA5-Land · geoBoundaries (CC-BY 4.0) · Sen1Floods11 (CC-BY 4.0). Context reports cited by link only.
                  </p>
                  <p className="mt-0.5 font-mono">AI Innovation Challenge & Technology Showcase 2027 · Track 1 (AI Only) · Agriculture & Disaster Management</p>
                </footer>
              </article>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
