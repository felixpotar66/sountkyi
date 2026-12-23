"use client";

import { useScope } from "@/features/national/Scope";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import type { UIMessage } from "ai";
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  ChevronDown,
  Eraser,
  Loader2,
  Send,
  Sparkles,
  Square,
  Wrench,
  X,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { MessageResponse } from "@/features/farming/ai-elements/message";
import {
  messageEvidence,
  messageReasoning,
  messageText,
  messageTools,
  useSountKyiChat,
} from "@/features/chat/useSountKyiChat";
import type { NationalPredictions } from "@/lib/data/types";
import type { ModelsFile } from "@/lib/engine-types";
import { useT } from "@/lib/i18n";
import type { MessageKey } from "@/lib/i18n/dictionary";
import { usePrefs } from "@/stores/prefs";
import { useUI } from "@/stores/ui";
import { cn } from "@/lib/utils";

const SUGGESTIONS: MessageKey[] = [
  "analyst.q1",
  "analyst.q2",
  "analyst.q3",
  "analyst.q4",
  "analyst.q5",
  "analyst.q6",
  "analyst.q7",
  "analyst.q8",
];

function evidenceHref(id: string): string {
  if (id === "datasets") return "/data";
  if (id === "sountkyi-earthnet-v1" || id === "sountkyi-earthnet") return "/engine";
  if (id === "usgs-catalog") return "/disasters";
  if (id === "NASA-GIBS" || id === "sentinel-2-l2a-magway-series") return "/explore";
  if (id === "crop-calendar" || id === "wfp-food-prices") return "/agriculture";
  if (id === "DMH-MOI" || id === "national-prediction-layer" || id.startsWith("national-")) return "/overview";
  return `/data#${encodeURIComponent(id)}`;
}

function formatToolLabel(name: string): string {
  return name.replace(/_/g, " ");
}

function isRunningState(state: string): boolean {
  return state === "input-streaming" || state === "input-available" || state === "call";
}

function isErrorState(state: string): boolean {
  return state === "output-error" || state === "output-denied" || state === "error";
}

function matchPlace(
  predictions: NationalPredictions,
  query: string,
  area: string,
  district: string,
) {
  const q = query.toLowerCase();
  const distHit =
    (district &&
      predictions.districts.find(
        (d) => d.id.toLowerCase() === district.toLowerCase() || d.name.toLowerCase() === district.toLowerCase(),
      )) ||
    predictions.districts.find((d) => q.includes(d.name.toLowerCase()) && d.name.length >= 4) ||
    null;
  const regHit =
    (distHit && predictions.regions.find((r) => r.id === distHit.region_id)) ||
    (area &&
      predictions.regions.find(
        (r) => r.id.toLowerCase() === area.toLowerCase() || r.name.toLowerCase() === area.toLowerCase(),
      )) ||
    predictions.regions.find(
      (r) => q.includes(r.id.toLowerCase()) || q.includes(r.name.toLowerCase()) || (r.name_my && query.includes(r.name_my)),
    ) ||
    null;
  return { distHit, regHit };
}

async function fetchJsonSafe<T>(url: string): Promise<T | null> {
  try {
    const r = await fetch(url, { cache: "force-cache" });
    if (!r.ok) return null;
    return (await r.json()) as T;
  } catch {
    return null;
  }
}

async function buildLocalSummary(
  question: string,
  locale: "en" | "my",
  area: string,
  district: string,
): Promise<{ text: string; toolName: string; evidenceId: string }> {
  const q = question.toLowerCase();
  const my = locale === "my" || /[\u1000-\u109f]/u.test(question);

  if (/(model|limit|accuracy|mae|fidelity|caveat|earthnet|neural|ကန့်သတ်|မော်ဒယ်)/i.test(q)) {
    const models = await fetchJsonSafe<ModelsFile>("/data/models.json");
    const model = models?.earth_net;
    const metrics = model?.test_metrics;
    const limitations = (model?.limitations ?? []).slice(0, 3);
    if (!model || !metrics) {
      return {
        text: my ? "EarthNet မော်ဒယ်အချက်အလက်ကို ဖတ်၍မရသေးပါ။ [sountkyi-earthnet-v1]" : "The EarthNet model card is not available in this session. [sountkyi-earthnet-v1]",
        toolName: "get_model_card",
        evidenceId: "sountkyi-earthnet-v1",
      };
    }
    const regions = model.split.test_regions.join(", ");
    const text = my
      ? [
          `**${model.name} — တိကျမှုနှင့် နည်းလမ်းမှတ်ချက်များ** [sountkyi-earthnet-v1]`,
          `- လေ့ကျင့်ရာတွင် မပါဝင်သော ${regions} ဒေသများမှ ${metrics.samples.toLocaleString("en")} နမူနာ: အမှတ် MAE **${metrics.score_mae.toFixed(3)} / 100** · အထွက်နှုန်း MAE **${metrics.yield_mae_t_per_ha.toFixed(4)} t/ha**`,
          `- ${model.architecture} · ${model.params.toLocaleString("en")} parameters · ${model.benchmark.locations_per_batch} နေရာ median ${model.benchmark.median_ms.toFixed(2)} ms`,
          `- Guard: ${model.guard.strategy}`,
          ...limitations.map((item) => `- ${item}`),
        ].join("\n\n")
      : [
          `**${model.name} — Fidelity & Method Notes** [sountkyi-earthnet-v1]`,
          `- Spatial holdout (${metrics.samples.toLocaleString("en")} samples · ${regions}): score MAE **${metrics.score_mae.toFixed(3)} / 100**, yield MAE **${metrics.yield_mae_t_per_ha.toFixed(4)} t/ha**`,
          `- ${model.architecture} · ${model.params.toLocaleString("en")} parameters · ${model.benchmark.locations_per_batch}-location median ${model.benchmark.median_ms.toFixed(2)} ms`,
          `- Guard: ${model.guard.strategy}`,
          ...limitations.map((item) => `- ${item}`),
        ].join("\n\n");
    return { text, toolName: "get_model_card", evidenceId: "sountkyi-earthnet-v1" };
  }

  if (/(dataset|licen[cs]e|source|catalog|လိုင်စင်|ဒေတာ)/i.test(q)) {
    const cat = await fetchJsonSafe<{
      datasets?: { id: string; name: string; provider: string; license: string }[];
    }>("/data/datasets.json");
    const rows = (cat?.datasets ?? []).slice(0, 6);
    const lines = rows.map((d) => `- **${d.name}** — ${d.provider} · \`${d.license}\``);
    const text = my
      ? [`**ဒေတာရင်းမြစ်နှင့် လိုင်စင်များ** (${cat?.datasets?.length ?? 0} ခု) [datasets]`, ...lines].join("\n\n")
      : [`**Catalogued Datasets & Licences** (${cat?.datasets?.length ?? 0} bundled) [datasets]`, ...lines].join("\n\n");
    return { text, toolName: "list_datasets", evidenceId: "datasets" };
  }

  const predictions = await fetchJsonSafe<NationalPredictions>("/data/national/predictions.json");
  if (!predictions) {
    return {
      text: my
        ? "ဒေသတွင်း အမျိုးသားခန့်မှန်းချက်ဖိုင် (`/data/national/predictions.json`) ကို ဖတ်၍မရသေးပါ။"
        : "National prediction bundle (`/data/national/predictions.json`) is not available in this session.",
      toolName: "get_national_summary",
      evidenceId: "national-prediction-layer",
    };
  }

  const { distHit, regHit } = matchPlace(predictions, question, area, district);

  if (distHit) {
    const regName = regHit?.name ?? distHit.region_id;
    const text = my
      ? [
          `**${distHit.name} (${regName})** — ${predictions.anchor_date} [national-${distHit.id}]`,
          `- ပေါင်းစပ်အန္တရာယ်: **${distHit.composite.score.toFixed(1)}/100** (${distHit.composite.level}) · ထိပ်တန်း: **${distHit.composite.top}**`,
          `- ရေလွှမ်း: **${distHit.hazard.flood.toFixed(1)}** · မိုးခေါင်: **${distHit.hazard.drought.toFixed(1)}** · မုန်တိုင်း: **${distHit.hazard.cyclone.toFixed(1)}** · ငလျင်: **${distHit.hazard.earthquake.toFixed(1)}**`,
          `- အပင်အခြေအနေ (CCI): **${distHit.crop.cci.toFixed(1)}/100** · အထွက်နှုန်းခန့်မှန်း: **${distHit.yield.t_per_ha.toFixed(2)} t/ha**`,
        ].join("\n\n")
      : [
          `**${distHit.name} (${regName})** — anchor ${predictions.anchor_date} [national-${distHit.id}]`,
          `- Composite risk: **${distHit.composite.score.toFixed(1)}/100** (${distHit.composite.level}) · top hazard: **${distHit.composite.top}**`,
          `- Flood: **${distHit.hazard.flood.toFixed(1)}** · Drought: **${distHit.hazard.drought.toFixed(1)}** · Cyclone: **${distHit.hazard.cyclone.toFixed(1)}** · Earthquake: **${distHit.hazard.earthquake.toFixed(1)}**`,
          `- Crop Condition Index (CCI): **${distHit.crop.cci.toFixed(1)}/100** · Yield: **${distHit.yield.t_per_ha.toFixed(2)} t/ha**`,
        ].join("\n\n");
    return { text, toolName: "get_district_forecast", evidenceId: `national-${distHit.id}` };
  }

  if (regHit) {
    const text = my
      ? [
          `**${regHit.name_my || regHit.name} (${regHit.name})** — ${predictions.anchor_date} [national-${regHit.id}]`,
          `- ပေါင်းစပ်အန္တရာယ်: **${regHit.composite.score.toFixed(1)}/100** (${regHit.composite.level}) · ထိပ်တန်း: **${regHit.composite.top}**`,
          `- ရေလွှမ်း: **${regHit.hazard.flood.score.toFixed(1)}** · မိုးခေါင်: **${regHit.hazard.drought.score.toFixed(1)}** · ပိုးအန္တရာယ်: **${regHit.pest.score.toFixed(1)}**`,
          `- အပင်အခြေအနေ (CCI): **${regHit.crop.cci.toFixed(1)}/100** · အထွက်နှုန်း: **${regHit.yield.t_per_ha.toFixed(2)} t/ha** (${Math.round(regHit.yield.production_t).toLocaleString()} t)`,
        ].join("\n\n")
      : [
          `**${regHit.name}** — anchor ${predictions.anchor_date} [national-${regHit.id}]`,
          `- Composite risk: **${regHit.composite.score.toFixed(1)}/100** (${regHit.composite.level}) · top hazard: **${regHit.composite.top}**`,
          `- Flood: **${regHit.hazard.flood.score.toFixed(1)}** · Drought: **${regHit.hazard.drought.score.toFixed(1)}** · Pest: **${regHit.pest.score.toFixed(1)}**`,
          `- Crop Condition Index (CCI): **${regHit.crop.cci.toFixed(1)}/100** · Yield: **${regHit.yield.t_per_ha.toFixed(2)} t/ha** (${Math.round(regHit.yield.production_t).toLocaleString()} t)`,
        ].join("\n\n");
    return { text, toolName: "get_region_forecast", evidenceId: `national-${regHit.id}` };
  }

  const topAlerts = predictions.national.alerts
    .slice(0, 4)
    .map((a) => `- **${a.district}** (${a.region_id}): ${a.hazard} **${a.score.toFixed(1)}**/100 (${a.level})`);
  const text = my
    ? [
        `**အမျိုးသား ခန့်မှန်းချက် အကျဉ်းချုပ်** — ${predictions.anchor_date} [national-prediction-layer]`,
        `- ခန့်မှန်းထုတ်လုပ်မှု: **${(predictions.national.production_forecast_t / 1_000_000).toFixed(2)} M t** · ပျမ်းမျှ CCI: **${predictions.national.mean_cci.toFixed(1)}/100**`,
        `- သတိပေးချက်ခရိုင်: **${predictions.national.districts_elevated}** (မြင့်/အလွန်မြင့် ${predictions.national.districts_high})`,
        ...topAlerts,
      ].join("\n\n")
    : [
        `**National Prediction Summary** — anchor ${predictions.anchor_date} [national-prediction-layer]`,
        `- Production forecast: **${(predictions.national.production_forecast_t / 1_000_000).toFixed(2)} M t** · Mean CCI: **${predictions.national.mean_cci.toFixed(1)}/100**`,
        `- Districts elevated+: **${predictions.national.districts_elevated}** (${predictions.national.districts_high} high)`,
        ...topAlerts,
      ].join("\n\n");
  return { text, toolName: "get_national_summary", evidenceId: "national-prediction-layer" };
}

function makeLocalMessages(
  userText: string,
  result: { text: string; toolName: string; evidenceId: string },
): [UIMessage, UIMessage] {
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  return [
    {
      id: `local-u-${stamp}`,
      role: "user",
      parts: [{ type: "text", text: userText }],
    } as UIMessage,
    {
      id: `local-a-${stamp}`,
      role: "assistant",
      parts: [
        {
          type: `tool-${result.toolName}`,
          state: "output-available",
          output: { status: "ok", evidence_id: result.evidenceId },
        },
        { type: "text", text: result.text },
      ],
    } as unknown as UIMessage,
  ];
}

export function AnalystDrawer() {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const open = useUI((s) => s.analystOpen);
  const setOpen = useUI((s) => s.setAnalystOpen);
  const analystSeedPrompt = useUI((s) => s.analystSeedPrompt);
  const clearAnalystSeed = useUI((s) => s.clearAnalystSeed);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const lastQuestionRef = useRef<string>("");
  const [input, setInput] = useState("");
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);
  const [localBusy, setLocalBusy] = useState(false);

  const { area, district } = useScope();

  const chat = useSountKyiChat({
    mode: "pro",
    chatId: "sountkyi-pro-session",
    language: locale === "my" ? "my" : "en",
    onError: (err) => {
      const msg = err?.message ?? "";
      if (/DEEPSEEK_API_KEY|not configured|503/i.test(msg) && lastQuestionRef.current) {
        setAiConfigured(false);
        const q = lastQuestionRef.current;
        lastQuestionRef.current = "";
        setLocalBusy(true);
        void buildLocalSummary(q, locale === "my" ? "my" : "en", area, district)
          .then((res) => {
            const [, assistantMsg] = makeLocalMessages(q, res);
            chat.setMessages((prev) => [...(prev as UIMessage[]), assistantMsg]);
          })
          .finally(() => setLocalBusy(false));
      }
    },
  });
  const busy = chat.status === "submitted" || chat.status === "streaming" || localBusy;

  useEffect(() => {
    let cancelled = false;
    fetch("/api/system", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { ai_configured?: boolean } | null) => {
        if (!cancelled && typeof d?.ai_configured === "boolean") {
          setAiConfigured(d.ai_configured);
        } else if (!cancelled) {
          setAiConfigured(false);
        }
      })
      .catch(() => {
        if (!cancelled) setAiConfigured(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      const id = window.setTimeout(() => inputRef.current?.focus(), 120);
      return () => window.clearTimeout(id);
    }
  }, [open]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [chat.messages, chat.status, localBusy, open]);

  useEffect(() => {
    const onReset = () => chat.setMessages([]);
    window.addEventListener("sountkyi:reset", onReset);
    return () => window.removeEventListener("sountkyi:reset", onReset);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const send = useCallback(
    (raw: string) => {
      const question = raw.trim();
      if (!question || busy) return;
      setInput("");
      const scopedText = area ? `[${[area, district].filter(Boolean).join(" · ")}] ${question}` : question;
      if (aiConfigured === false) {
        setLocalBusy(true);
        void buildLocalSummary(scopedText, locale === "my" ? "my" : "en", area, district)
          .then((res) => {
            const pair = makeLocalMessages(scopedText, res);
            chat.setMessages((prev) => [...(prev as UIMessage[]), ...pair]);
          })
          .finally(() => setLocalBusy(false));
        return;
      }
      lastQuestionRef.current = scopedText;
      void chat.sendMessage({ text: scopedText });
    },
    [aiConfigured, area, busy, chat, district, locale],
  );

  useEffect(() => {
    if (open && analystSeedPrompt && !busy && aiConfigured !== null) {
      const seed = analystSeedPrompt;
      clearAnalystSeed();
      send(seed);
    }
  }, [aiConfigured, analystSeedPrompt, busy, clearAnalystSeed, open, send]);

  const messages = chat.messages as UIMessage[];
  const placeLabel = [district, area].filter(Boolean).join(", ");
  const promptList = useMemo(() => {
    const base = SUGGESTIONS.map((k) => ({ key: k, label: t(k), muted: k === "analyst.q6" }));
    if (!placeLabel) return base;
    const contextual =
      locale === "my"
        ? [
            {
              key: "ctx-1",
              label: `${placeLabel} အတွက် ဘေးအန္တရာယ်နှင့် သီးနှံအခြေအနေ အကျဉ်းချုပ်ပေးပါ။`,
              muted: false,
            },
            {
              key: "ctx-2",
              label: `${placeLabel} ရှိ တောင်သူများ ဒီလ ဘာသတိထားသင့်လဲ။`,
              muted: false,
            },
          ]
        : [
            {
              key: "ctx-1",
              label: `Summarize hazards & crop outlook for ${placeLabel}.`,
              muted: false,
            },
            {
              key: "ctx-2",
              label: `What should farmers in ${placeLabel} watch this month?`,
              muted: false,
            },
          ];
    return [...contextual, ...base];
  }, [locale, placeLabel, t]);

  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="sk-overlay fixed inset-0 z-[95] animate-fade" />
        <DialogPrimitive.Content
          className="analyst-sheet fixed right-0 top-0 z-[96] flex h-dvh w-[min(100vw,31rem)] flex-col border-l border-line bg-panel shadow-pop outline-none animate-fade-up"
          aria-describedby={undefined}
        >
          <DialogPrimitive.Title className="sr-only">{t("analyst.title")}</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">{t("analyst.sub")}</DialogPrimitive.Description>

          {/* header */}
          <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
            <div className="flex min-w-0 items-start gap-2.5">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent-strong">
                <Sparkles size={16} />
              </span>
              <div className="min-w-0">
                <p className="text-[0.9375rem] font-semibold leading-tight text-ink-strong">
                  {t("analyst.title")}
                </p>
                <p className="mt-0.5 text-[0.6875rem] leading-relaxed text-muted">{t("analyst.sub")}</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-0.5">
              {busy && !localBusy ? (
                <button
                  type="button"
                  onClick={() => chat.stop()}
                  aria-label={t("analyst.stop")}
                  title={t("analyst.stop")}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-panel-2 hover:text-ink"
                >
                  <Square size={14} />
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => chat.setMessages([])}
                disabled={messages.length === 0 || busy}
                aria-label={t("analyst.clear")}
                title={t("analyst.clear")}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-panel-2 hover:text-ink disabled:opacity-40"
              >
                <Eraser size={15} />
              </button>
              <DialogPrimitive.Close asChild>
                <button
                  type="button"
                  aria-label={t("common.close")}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-panel-2 hover:text-ink"
                >
                  <X size={16} />
                </button>
              </DialogPrimitive.Close>
            </div>
          </div>

          {/* status strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-panel-2/60 px-4 py-2">
            {aiConfigured === true ? (
              <>
                <Badge tone="ok" dot pulse={busy} mono>
                  {t("analyst.mode.llm")}
                </Badge>
                <span className="telemetry text-[0.625rem] text-faint">deepseek-flash</span>
              </>
            ) : aiConfigured === false ? (
              <>
                <Badge tone="hazard" dot mono>
                  {t("analyst.mode.deterministic")}
                </Badge>
                <span className="text-[0.625rem] text-faint">offline bundle</span>
              </>
            ) : (
              <>
                <Badge tone="neutral" dot mono>
                  {t("common.loading")}
                </Badge>
                <span className="telemetry text-[0.625rem] text-faint">deepseek-flash</span>
              </>
            )}
          </div>

          {/* messages */}
          <div className="scroll-area min-h-0 flex-1 px-4 py-4">
            {messages.length === 0 ? (
              <div className="flex flex-col gap-3.5">
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-strong">
                    <Sparkles size={12} />
                  </span>
                  <p className="text-sm font-medium leading-relaxed text-ink">{t("analyst.greeting")}</p>
                </div>
                {aiConfigured === false ? (
                  <div className="flex items-start gap-2 rounded-md border border-hazard-line bg-hazard-soft px-3 py-2 text-[0.6875rem] leading-relaxed text-ink">
                    <AlertTriangle size={13} className="mt-0.5 shrink-0 text-hazard-strong" />
                    <p className="text-muted">{t("analyst.offline.body")}</p>
                  </div>
                ) : null}
                <div>
                  <p className="eyebrow !text-[0.625rem]">{t("analyst.suggested")}</p>
                  <div className="analyst-prompts mt-2.5 flex flex-col gap-1.5">
                    {promptList.map((p) => (
                      <button
                        key={p.key}
                        type="button"
                        disabled={busy}
                        onClick={() => send(p.label)}
                        className={cn(
                          "rounded-md border border-line bg-panel-2 px-2.5 py-1.5 text-left text-[0.71875rem] leading-snug text-ink transition-colors hover:border-accent-line hover:bg-accent-soft/50 disabled:opacity-50",
                          p.muted && "text-muted",
                          p.key.startsWith("ctx-") && "border-accent-line/60 bg-accent-soft/30",
                        )}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-3.5">
                {messages.map((m, mi) => {
                  if (m.role === "user") {
                    return (
                      <div key={m.id} className="flex justify-end">
                        <p className="max-w-[88%] rounded-md rounded-tr-sm bg-accent px-3 py-2 text-xs leading-relaxed text-[var(--accent-ink)]">
                          {messageText(m)}
                        </p>
                      </div>
                    );
                  }
                  const text = messageText(m);
                  const reasoning = messageReasoning(m);
                  const tools = messageTools(m);
                  const evidence = messageEvidence(m);
                  return (
                    <div key={m.id} className="flex items-start gap-2.5">
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-strong">
                        <Sparkles size={12} />
                      </span>
                      <div className="min-w-0 flex-1 space-y-2">
                        {reasoning ? (
                          <details className="group rounded-md border border-line bg-panel px-2.5 py-1.5">
                            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-[0.625rem] font-medium text-faint hover:text-muted">
                              <span className="inline-flex items-center gap-1.5">
                                <Brain size={11} />
                                {t("analyst.reasoning")}
                              </span>
                              <ChevronDown
                                size={12}
                                className="transition-transform group-open:rotate-180"
                              />
                            </summary>
                            <div className="mt-1.5 border-t border-line pt-1.5 text-[0.6875rem] leading-relaxed whitespace-pre-wrap text-muted">
                              {reasoning}
                            </div>
                          </details>
                        ) : null}

                        {tools.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {tools.map((tc, i) => {
                              const running = isRunningState(tc.state);
                              const errored = isErrorState(tc.state);
                              return (
                                <span
                                  key={`${tc.name}-${i}`}
                                  className={cn(
                                    "telemetry inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[0.625rem]",
                                    errored
                                      ? "border-critical-line bg-critical-soft text-critical-strong"
                                      : running
                                        ? "border-accent-line bg-accent-soft text-accent-strong"
                                        : "border-ok/40 bg-ok-soft text-ok",
                                  )}
                                >
                                  {errored ? (
                                    <XCircle size={10} />
                                  ) : running ? (
                                    <Loader2 size={10} className="animate-spin" />
                                  ) : (
                                    <CheckCircle2 size={10} />
                                  )}
                                  <span>{formatToolLabel(tc.name)}</span>
                                  <span className="opacity-80">
                                    ·{" "}
                                    {errored
                                      ? t("analyst.tool.error")
                                      : running
                                        ? t("analyst.tool.running")
                                        : t("analyst.tool.completed")}
                                  </span>
                                </span>
                              );
                            })}
                          </div>
                        ) : null}

                        <div className="rounded-md rounded-tl-sm border border-line bg-panel-2 px-3 py-2.5 text-xs leading-relaxed text-ink [&_a]:text-accent-strong [&_a]:underline [&_li]:my-0.5 [&_p]:my-1.5 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0 [&_strong]:font-semibold [&_strong]:text-ink-strong [&_ul]:list-disc [&_ul]:pl-4">
                          {text ? (
                            <MessageResponse>{text}</MessageResponse>
                          ) : busy && mi === messages.length - 1 ? (
                            <span className="text-muted">{t("analyst.thinking")}</span>
                          ) : null}
                        </div>

                        {tools.some((tc) => tc.output) ? (
                          <details className="group rounded-md border border-line bg-panel px-2.5 py-1.5">
                            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-[0.625rem] font-medium text-faint">
                              <span className="inline-flex items-center gap-1.5">
                                <Wrench size={11} />
                                {t("analyst.tools")} ({tools.filter((tc) => tc.output).length})
                              </span>
                              <ChevronDown
                                size={12}
                                className="transition-transform group-open:rotate-180"
                              />
                            </summary>
                            <ul className="mt-1.5 flex flex-col gap-1">
                              {tools
                                .filter((tc) => tc.output)
                                .map((tc, i) => (
                                  <li key={i} className="text-[0.625rem] leading-relaxed text-muted">
                                    <span className="telemetry text-accent-strong">{tc.name}</span>
                                    <span className="telemetry text-faint">
                                      {" "}
                                      — {String(tc.output?.["status"] ?? "ok")}
                                    </span>
                                  </li>
                                ))}
                            </ul>
                          </details>
                        ) : null}

                        {evidence.length > 0 ? (
                          <div>
                            <p className="eyebrow !text-[0.5625rem]">{t("analyst.evidence")}</p>
                            <ul className="mt-1.5 flex flex-wrap gap-1.5">
                              {evidence.map((ev, i) => (
                                <li key={`${ev.id}-${i}`}>
                                  <Link
                                    href={evidenceHref(ev.id)}
                                    onClick={() => setOpen(false)}
                                    className="telemetry inline-flex items-center gap-1 rounded-xs border border-line bg-panel px-1.5 py-0.5 text-[0.5625rem] text-muted transition-colors hover:border-accent-line hover:text-accent-strong"
                                  >
                                    {ev.id}
                                  </Link>
                                </li>
                              ))}
                            </ul>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
                {chat.status === "submitted" || localBusy ? (
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-strong">
                      <Sparkles size={12} className="animate-[sk-pulse-dot_1.2s_ease-in-out_infinite]" />
                    </span>
                    <span className="text-[0.6875rem] text-muted">{t("analyst.thinking")}</span>
                  </div>
                ) : null}
                {chat.error && aiConfigured !== false ? (
                  <div className="flex items-start gap-2.5 rounded-md border border-critical-line bg-critical-soft px-3 py-2.5 text-[0.6875rem] leading-relaxed text-ink">
                    <AlertTriangle size={14} className="mt-0.5 shrink-0 text-critical-strong" />
                    <p className="text-muted">{chat.error.message || t("analyst.error")}</p>
                  </div>
                ) : null}
                <div ref={endRef} />
              </div>
            )}
          </div>

          {/* input */}
          <div className="border-t border-line bg-panel px-3.5 pb-3.5 pt-3">
            <div className="flex items-end gap-2 rounded-md border border-line bg-panel-2 px-2.5 py-2 transition-colors focus-within:border-accent focus-within:ring-1 focus-within:ring-accent/30">
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    send(input);
                  }
                }}
                rows={2}
                maxLength={600}
                disabled={busy}
                placeholder={t("analyst.input.placeholder")}
                aria-label={t("analyst.input.placeholder")}
                style={{ outline: "none", outlineOffset: 0 }}
                className="min-h-[2.5rem] flex-1 resize-none border-0 bg-transparent text-xs leading-relaxed text-ink focus:outline-none focus-visible:outline-none placeholder:text-faint disabled:opacity-60"
              />
              <button
                type="button"
                onClick={() => send(input)}
                disabled={!input.trim() || busy}
                aria-label={t("analyst.send")}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-accent text-[var(--accent-ink)] transition-[filter] hover:brightness-110 disabled:opacity-40"
              >
                <Send size={15} />
              </button>
            </div>
            <p className="mt-1.5 text-[0.5625rem] leading-relaxed text-faint">
              {t("explore.inspector.reviewNote")}
            </p>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
