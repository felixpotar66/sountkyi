"use client";

import NextImage from "next/image";
import { isToolUIPart, type UIMessage } from "ai";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Button } from "@/features/farming/ui/button";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/features/farming/ui/select";
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "@/features/farming/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/features/farming/ai-elements/message";
import {
  PromptInput,
  PromptInputTextarea,
  PromptInputFooter,
  PromptInputSubmit,
} from "@/features/farming/ai-elements/prompt-input";
import { Shimmer } from "@/features/farming/ai-elements/shimmer";
import {
  Leaf,
  Bug,
  CloudRain,
  ImagePlus,
  X,
  Trash2,
  ShieldCheck,
  Send,
  CheckCircle2,
  Loader2,
  Circle,
} from "lucide-react";
import { useApp } from "@/features/farming/lib/AppContext";
import { useI18n } from "@/features/farming/lib/useI18n";
import { farmDisplayName } from "@/features/farming/lib/use-farm-plan";
import { cn } from "@/lib/utils";
import { imageBytes } from "./validation";
import { preparePhoto } from "./photo";
import { AdvisorToolPart, AdvisorSourceUrlPart } from "./AdvisorToolParts";
import { useAdvisorTransport, type AdvisorMode } from "./use-advisor-transport";

const CROP_IMAGES: Record<string, string> = {
  sesame: "/data/farmer/img/sesame.jpg",
  groundnut: "/data/farmer/img/groundnut.jpg",
  "green-gram": "/data/farmer/img/green-gram.jpg",
  "black-gram": "/data/farmer/img/black-gram.jpg",
  chickpea: "/data/farmer/img/chickpea.jpg",
  "pigeon-pea": "/data/farmer/img/pigeon-pea.jpg",
};

function toolNameFromPart(part: unknown): string {
  const p = part as { type?: string; toolName?: string };
  if (p.type === "dynamic-tool" && typeof p.toolName === "string") return p.toolName;
  if (typeof p.type === "string" && p.type.startsWith("tool-")) return p.type.slice("tool-".length);
  return "";
}

function StepStrip({
  messages,
  status,
  language,
}: {
  messages: UIMessage[];
  status: string;
  language: "en" | "my";
}) {
  const my = language === "my";
  const lastUser = [...messages].reverse().find((m) => m.role === "user");
  const hasPhoto = Boolean(lastUser?.parts.some((p) => p.type === "file"));
  const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant");
  const parts = (lastAssistant?.parts ?? []) as { type?: string; state?: string; text?: string }[];

  const calledNasa = parts.some((p) => toolNameFromPart(p) === "farmObservations");
  const doneNasa = parts.some(
    (p) => toolNameFromPart(p) === "farmObservations" && p.state === "output-available",
  );
  const calledRisk = parts.some((p) =>
    ["get_district_forecast", "get_region_forecast", "recommend_crops", "get_crop_prices"].includes(
      toolNameFromPart(p),
    ),
  );
  const doneRisk = parts.some(
    (p) =>
      ["get_district_forecast", "get_region_forecast", "recommend_crops", "get_crop_prices"].includes(
        toolNameFromPart(p),
      ) && p.state === "output-available",
  );
  const hasText = parts.some((p) => p.type === "text" && (p.text ?? "").trim().length > 0);

  const steps = [
    {
      label: hasPhoto
        ? my
          ? "ဓာတ်ပုံ စစ်ဆေးနေသည်"
          : "Scanning photo"
        : my
          ? "မေးခွန်း ဖတ်နေသည်"
          : "Reading question",
      state: status === "submitted" && !parts.length ? "active" : "done",
    },
    {
      label: my ? "NASA မြေအစိုဓာတ်" : "NASA soil wetness",
      state: doneNasa ? "done" : calledNasa ? "active" : hasText ? "done" : "idle",
    },
    {
      label: my ? "ခရိုင်အန္တရာယ် စစ်ဆေး" : "District risk",
      state: doneRisk ? "done" : calledRisk ? "active" : hasText ? "done" : "idle",
    },
    {
      label: my ? "အစီအစဉ် ရေးဆွဲနေသည်" : "Building plan",
      state: hasText ? "active" : "idle",
    },
  ] as const;

  return (
    <div
      className="flex flex-wrap items-center gap-1.5 rounded-lg border border-border bg-card/80 px-2.5 py-1.5 text-[11px]"
      aria-live="polite"
    >
      {steps.map((step, i) => (
        <span
          key={step.label}
          className={cn(
            "inline-flex items-center gap-1 rounded-full px-2 py-0.5 transition-colors",
            step.state === "done"
              ? "bg-ok-soft text-ok"
              : step.state === "active"
                ? "bg-accent-soft text-accent-strong"
                : "text-muted-foreground",
          )}
        >
          {step.state === "done" ? (
            <CheckCircle2 className="size-3" />
          ) : step.state === "active" ? (
            <Loader2 className="size-3 animate-spin" />
          ) : (
            <Circle className="size-2.5 opacity-60" />
          )}
          <span>{step.label}</span>
          {i < steps.length - 1 && <span className="ml-1 opacity-40">→</span>}
        </span>
      ))}
    </div>
  );
}

export default function AdvisorPage() {
  const { farms, activeFarm, setActiveFarm, language } = useApp();
  const { t, cropName } = useI18n();
  const my = language === "my";
  const searchParams = useSearchParams();
  const initialMode = searchParams.get("mode");
  const [mode, setMode] = useState<AdvisorMode>(
    initialMode === "disease" || initialMode === "pest" || initialMode === "disaster"
      ? initialMode
      : "disease",
  );
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState("");
  const textarea = useRef<HTMLTextAreaElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const { messages, sendMessage, status, stop, error, setMessages } = useAdvisorTransport({
    mode,
    language,
    farm: activeFarm,
    onError: (e) => setNotice(e.message),
    onFinish: () => {
      textarea.current?.focus({ preventScroll: true });
    },
  });
  const busy = status === "submitted" || status === "streaming" || uploading;
  const activeCropSlug = activeFarm?.setup?.currentCrop;
  const activeCropLabel =
    activeFarm?.cropReference?.name ?? (activeCropSlug ? cropName(activeCropSlug) : "");
  const advisorIdentity =
    (activeCropSlug && CROP_IMAGES[activeCropSlug]) || "/data/farmer/img/farm-hero.jpg";

  useEffect(() => {
    if (!busy) textarea.current?.focus({ preventScroll: true });
  }, [busy]);
  useEffect(() => {
    if (!photo) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  async function submit() {
    if (busy || (!text.trim() && !photo)) return;
    setNotice("");
    setUploading(true);
    try {
      const files: { type: "file"; mediaType: string; url: string; filename: string }[] = [];
      if (photo) {
        imageBytes(new Uint8Array(await photo.arrayBuffer()), photo.type);
        const url = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () =>
            typeof reader.result === "string"
              ? resolve(reader.result)
              : reject(new Error(my ? "ဓာတ်ပုံ ဖတ်မရပါ။" : "Could not read photo."));
          reader.onerror = () => reject(new Error(my ? "ဓာတ်ပုံ ဖတ်မရပါ။" : "Could not read photo."));
          reader.readAsDataURL(photo);
        });
        files.push({ type: "file", mediaType: photo.type, url, filename: photo.name });
      }
      const question = text.trim() || t("advisor.photoQuestion");
      setUploading(false);
      void sendMessage({ text: question, files });
      setText("");
      setPhoto(null);
      textarea.current?.focus({ preventScroll: true });
    } catch (e) {
      setNotice(e instanceof Error ? e.message : my ? "ပို့၍မရပါ။" : "Could not send.");
      setUploading(false);
    }
  }

  const modes = [
    {
      id: "disease" as const,
      icon: Leaf,
      title: t("advisor.mode.disease.title"),
      desc: t("advisor.mode.disease.desc"),
    },
    {
      id: "pest" as const,
      icon: Bug,
      title: t("advisor.mode.pest.title"),
      desc: t("advisor.mode.pest.desc"),
    },
    {
      id: "disaster" as const,
      icon: CloudRain,
      title: t("advisor.mode.disaster.title"),
      desc: t("advisor.mode.disaster.desc"),
    },
  ];

  const suggestions = useMemo(() => {
    const base =
      mode === "disease"
        ? [t("advisor.suggest.disease.1"), t("advisor.suggest.disease.2")]
        : mode === "pest"
          ? [t("advisor.suggest.pest.1"), t("advisor.suggest.pest.2")]
          : [t("advisor.suggest.disaster.1"), t("advisor.suggest.disaster.2")];
    if (!activeFarm) return base;
    const cropText = activeCropLabel || (my ? "သီးနှံ" : "crop");
    const placeText = activeFarm.districtId
      ? activeFarm.districtId.replace(/-\d+$/, "")
      : activeFarm.name;
    const extra =
      mode === "disease"
        ? my
          ? `${cropText} အရွက်ဝါလာလျှင် ဘာစစ်ဆေးသင့်လဲ။`
          : `Yellowing leaves on my ${cropText} — what should I check?`
        : mode === "pest"
          ? my
            ? `${cropText} တွင် အဖြစ်များသော ပိုးမွှားများကို ဘယ်လိုစစ်မလဲ။`
            : `Which pests should I scout for on ${cropText} this week?`
          : my
            ? `${placeText} အတွက် လာမည့် ၁၆ ရက် မိုးနှင့် ဘေးအန္တရာယ် ပြောပြပါ။`
            : `16-day rain and hazard outlook for ${placeText}.`;
    return [extra, ...base];
  }, [activeCropLabel, activeFarm, mode, my, t]);

  async function deleteHistory() {
    if (!window.confirm(t("advisor.deleteConfirm"))) return;
    setMessages([]);
    setText("");
    setPhoto(null);
    setNotice("");
    textarea.current?.focus({ preventScroll: true });
  }

  return (
    <div className="advisor-page">
      <main id="main" className="advisor-main" style={{ padding: "14px 24px 18px" }}>
        <div className="advisor-heading" style={{ alignItems: "center" }}>
          <div>
            <p className="text-xs font-semibold tracking-wide text-primary uppercase">SountKyi</p>
            <h1 className="font-display text-2xl leading-tight">
              {my ? "AI စိုက်ပျိုးရေး အကြံပေး" : "AI Agriculture Advisor"}
            </h1>
            <p className="mt-0.5 text-sm text-muted-foreground">{t("advisor.subtitle")}</p>
          </div>
          <div className="flex gap-2">
            <Button
              variant="ghost"
              size="icon"
              title={t("advisor.deleteHistory")}
              aria-label={t("advisor.deleteHistory")}
              onClick={deleteHistory}
              disabled={busy}
            >
              <Trash2 />
            </Button>
          </div>
        </div>

        <div
          className="advisor-context"
          style={{ padding: "10px 0", gap: "10px" }}
        >
          <span className="text-xs font-semibold">{t("advisor.fieldLabel")}</span>
          <Select
            value={activeFarm?.id ?? "none"}
            onValueChange={(v) => setActiveFarm(v === "none" ? null : v)}
            disabled={busy}
          >
            <SelectTrigger className="h-9 min-h-9 w-full sm:w-64" aria-label={t("advisor.fieldLabel")}>
              <SelectValue>
                {activeFarm ? farmDisplayName(activeFarm, t) : t("advisor.generalQuestion")}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">{t("advisor.generalQuestion")}</SelectItem>
              {farms.map((f) => (
                <SelectItem key={f.id} value={f.id}>
                  {farmDisplayName(f, t)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {activeFarm && (
            <span className="text-xs text-muted-foreground">
              {activeCropLabel ? `${activeCropLabel} · ` : ""}
              {activeFarm.areaAcres.toFixed(1)} {t("common.acres")}
            </span>
          )}
        </div>

        <div className="advisor-modes" style={{ margin: "10px 0 8px", gap: "10px" }}>
          {modes.map(({ id, icon: Icon, title, desc }) => (
            <Button
              key={id}
              variant="outline"
              aria-pressed={mode === id}
              disabled={busy}
              onClick={() => setMode(id)}
              className="advisor-mode"
              style={{ minHeight: "60px", padding: "10px 12px" }}
            >
              <Icon />
              <span>
                <strong style={{ fontSize: "13px" }}>{title}</strong>
                <small style={{ marginTop: "2px", fontSize: "11px" }}>{desc}</small>
              </span>
            </Button>
          ))}
        </div>

        <div className="advisor-trust" style={{ fontSize: "12px", alignItems: "center" }}>
          <ShieldCheck size={15} />
          <span>{t("advisor.trustNote")}</span>
        </div>

        <Conversation
          className="advisor-conversation"
          style={{ height: "clamp(220px, 34vh, 330px)", minHeight: "200px", marginTop: "8px" }}
        >
          <ConversationContent className="gap-4 p-3">
            {messages.length === 0 && (
              <div className="advisor-empty" style={{ minHeight: "150px", gap: "10px" }}>
                <NextImage
                  src={advisorIdentity}
                  alt={activeCropLabel || (my ? "စိုက်ခင်းဓာတ်ပုံ" : "Field overview")}
                  width={68}
                  height={68}
                  sizes="68px"
                  className="h-[68px] w-[68px] rounded-full object-cover ring-2 ring-border"
                />
                <h2 style={{ fontSize: "16px" }}>{t("advisor.emptyTitle")}</h2>
              </div>
            )}
            {messages.map((message) => (
              <Message key={message.id} from={message.role} className="advisor-message" style={{ marginBottom: "8px" }}>
                <p className="text-xs font-semibold text-muted-foreground">
                  {message.role === "user" ? t("advisor.roleUser") : t("advisor.assistantNote")}
                </p>
                <MessageContent>
                  {message.parts.map((part, i) => {
                    if (part.type === "text")
                      return <MessageResponse key={i}>{part.text}</MessageResponse>;
                    if (part.type === "file")
                      return (
                        <img
                          key={i}
                          src={part.url}
                          alt={t("advisor.plantPhotoAlt")}
                          loading="lazy"
                          decoding="async"
                          className="max-h-48 max-w-full rounded-md object-contain"
                        />
                      );
                    if (part.type === "reasoning")
                      return (
                        <details key={i} className="text-xs text-muted-foreground">
                          <summary>{t("advisor.assessmentNotes")}</summary>
                          <MessageResponse>{part.text}</MessageResponse>
                        </details>
                      );
                    if (isToolUIPart(part)) return <AdvisorToolPart key={i} part={part} />;
                    if (part.type === "source-url")
                      return <AdvisorSourceUrlPart key={i} part={part} />;
                    return null;
                  })}
                </MessageContent>
                {message.role === "assistant" && (
                  <p className="text-[11px] text-muted-foreground">{t("advisor.assistantNote")}</p>
                )}
              </Message>
            ))}
            {(status === "submitted" || status === "streaming") && (
              <div className="space-y-2">
                <StepStrip messages={messages as UIMessage[]} status={status} language={language} />
                {!messages.at(-1)?.parts.some((p) => p.type === "text" && p.text) && (
                  <Shimmer>{t("advisor.assessing")}</Shimmer>
                )}
              </div>
            )}
          </ConversationContent>
          <ConversationScrollButton />
        </Conversation>

        <div className="advisor-compose">
          <div className="advisor-suggestions" style={{ margin: "10px 0 8px", gap: "6px" }}>
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                disabled={busy}
                onClick={() => {
                  setText(s);
                  textarea.current?.focus({ preventScroll: true });
                }}
                className="rounded-full border border-border bg-card px-3.5 py-1.5 text-left text-xs text-foreground transition-colors hover:border-primary hover:bg-secondary disabled:opacity-50"
              >
                {s}
              </button>
            ))}
          </div>
          {preview && (
            <div className="advisor-preview">
              <img src={preview} alt={t("advisor.previewAlt")} decoding="async" />
              <Button
                type="button"
                size="icon"
                variant="secondary"
                aria-label={my ? "ဓာတ်ပုံ ဖယ်ရှားရန်" : "Remove photo"}
                disabled={busy}
                onClick={() => setPhoto(null)}
              >
                <X />
              </Button>
            </div>
          )}
          {(notice || error) && (
            <p role="alert" className="mb-2 text-xs text-destructive">
              {notice || error?.message}
            </p>
          )}
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              try {
                setPhoto(await preparePhoto(f));
                setNotice("");
              } catch (err) {
                setNotice(err instanceof Error ? err.message : my ? "ဓာတ်ပုံ မမှန်ကန်ပါ" : "Invalid photo");
              }
            }}
          />
          <PromptInput
            onSubmit={submit}
            className="rounded-lg border border-border bg-card focus-within:border-primary focus-within:ring-1 focus-within:ring-primary/30"
          >
            <PromptInputTextarea
              ref={textarea}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={t("advisor.placeholder")}
              aria-label={t("advisor.placeholder")}
              disabled={busy}
              style={{ outline: "none", outlineOffset: 0 }}
              className="min-h-16 text-sm focus:outline-none focus-visible:outline-none focus-visible:ring-0"
            />
            <PromptInputFooter className="justify-between px-2 pb-2 pt-1">
              <Button
                type="button"
                variant="ghost"
                disabled={busy}
                onClick={() => input.current?.click()}
                title={t("advisor.addPhoto")}
                aria-label={t("advisor.addPhoto")}
                className="min-h-9"
              >
                <ImagePlus />
                <span>{t("advisor.addPhoto")}</span>
              </Button>
              <PromptInputSubmit
                className="size-9"
                status={status}
                onStop={stop}
                disabled={uploading || (!busy && !text.trim() && !photo)}
                title={busy ? (my ? "ရပ်ရန်" : "Stop") : my ? "ပို့ရန်" : "Send"}
              >
                {!busy && <Send />}
              </PromptInputSubmit>
            </PromptInputFooter>
          </PromptInput>
          <p className="mt-1.5 text-[11px] text-muted-foreground">{t("advisor.compressionNote")}</p>
        </div>
      </main>
    </div>
  );
}
