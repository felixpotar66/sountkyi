"use client";
import { useState, useEffect, useRef } from "react";
import { Satellite as Dish, Download } from "lucide-react";
import { type Product, type Satellite, vegetationTrend, gibsUrl } from "@/lib/data/satellite";
import { usePublicJson } from "@/lib/data/hooks";
import { Skeleton } from "@/components/ui/Feedback";
import { useScope, type Clip } from "./Scope";
import { available, compare, root } from "./raster";

type Props = { my: boolean; ids: string[]; name: string; kind: Product };
const num = (n: number) => n.toLocaleString("en", { maximumFractionDigits: 0 });
const val = (n: number, d: number) => (d ? (n / d).toFixed(3) : "—");
const pct = (n: number, d: number) => (d ? ((100 * n) / d).toFixed(1) + "%" : "—");
export function SatellitePanel(props: Props) {
  const meta = usePublicJson<Satellite>(root + "index.json");
  if (meta.data) return <Scenes {...props} meta={meta.data} key={props.kind} />;
  if (meta.isError) return <p className="panel p-5 text-sm text-muted">VIIRS —</p>;
  return (
    <section className="panel min-w-0 p-4 sm:p-5" aria-busy="true">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-3.5 w-44" />
          <Skeleton className="h-6 w-72" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-9 w-32" />
          <Skeleton className="h-9 w-32" />
        </div>
      </div>
      <div className="mt-4 grid gap-5 lg:grid-cols-[1.12fr_1fr]">
        <Skeleton className="h-[380px] rounded-xl" />
        <div className="grid grid-cols-2 gap-3 self-center">
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
      </div>
    </section>
  );
}
function Scenes({ my, ids, name, kind, meta }: Props & { meta: Satellite }) {
  const tr = (a: string, b: string) => (my ? b : a);
  const flood = kind === "flood";
  const dates = available(meta, kind);
  const defaultStart = dates[flood ? Math.min(1, Math.max(0, dates.length - 1)) : Math.min(3, Math.max(0, dates.length - 1))] ?? "";
  const defaultEnd = dates[0] ?? "";
  const { snapshot, record } = useScope();
  const scope = ids.join(",");
  const previous = snapshot?.kind === kind && snapshot.scope === scope ? snapshot : undefined;
  const [start, setStart] = useState(previous?.start ?? defaultStart),
    [end, setEnd] = useState(previous?.end ?? defaultEnd);
  const [box, setBox] = useState<{ scope: string; clip: Clip } | undefined>(
    previous?.clip ? { scope, clip: previous.clip } : undefined,
  );
  const clip = box?.scope === scope ? box.clip : undefined;
  const [drawing, setDrawing] = useState(false);
  const [rect, setRect] = useState<Clip>();
  const [custom, setCustom] = useState(!dates.includes(start) || !dates.includes(end));

  const [view, setView] = useState(2);

  const [error, setError] = useState(false);
  const token = [scope, kind, start, end, clip].join("|");
  const [result, setScene] = useState<Awaited<ReturnType<typeof compare>> & { token: string }>();
  const scene = result?.token === token ? result : undefined;
  const canvas = useRef<HTMLCanvasElement>(null);
  function position(e: React.PointerEvent<HTMLCanvasElement>): [number, number] {
    const c = e.currentTarget,
      r = c.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }
  function finish(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!rect || !scene) return;
    const c = e.currentTarget,
      r = c.getBoundingClientRect();
    const ratio = Math.min(r.width / c.width, r.height / c.height);
    const [a, b] = position(e);
    const x = (v: number) => scene.left + Math.floor((v - (r.width - c.width * ratio) / 2) / ratio);
    const y = (v: number) => scene.top + Math.floor((v - (r.height - c.height * ratio) / 2) / ratio);
    if (Math.abs(a - rect[0]) > 5 && Math.abs(b - rect[1]) > 5) {
      setBox({
        scope,
        clip: [
          x(Math.min(a, rect[0])),
          y(Math.min(b, rect[1])),
          x(Math.max(a, rect[0])),
          y(Math.max(b, rect[1])),
        ],
      });
      setDrawing(false);
    }
    setRect(undefined);
  }
  useEffect(() => {
    const controller = new AbortController();
    setScene(undefined);
    setError(false);
    if (start && end && start < end)
      compare(meta, scope.split(","), kind, start, end, controller.signal, clip)
        .then((r) => {
          if (!controller.signal.aborted) setScene({ ...r, token });
        })
        .catch(() => {
          if (!controller.signal.aborted) setError(true);
        });
    return () => controller.abort();
  }, [meta, scope, start, end, kind, clip, token]);
  useEffect(() => {
    const c = canvas.current,
      frame = scene?.images[view];
    if (!c || !frame) return;
    c.width = frame.width;
    c.height = frame.height;
    c.getContext("2d")!.drawImage(frame, 0, 0);
  }, [scene, view]);
  const s = scene?.totals;
  const area = (n: number) => (s?.valid ? num(n) + " ha" : "—");
  const pairs = !s
    ? []
    : flood
      ? [
          [tr("New water", "ရေအသစ်"), area(s.new)],
          [tr("New water on cropland", "ရေလွှမ်းစိုက်ခင်း"), s.pairedCrop ? area(s.cropNew) : "—"],
          [tr("Persistent water", "ဆက်ရှိသောရေ"), area(s.persistent)],
          [tr("Receded water", "ရေကျသွားသောနေရာ"), area(s.receded)],
          [tr("Water before", "ယခင်ရေဧရိယာ"), area(s.pre)],
          [tr("Water after", "နောက်ပိုင်းရေဧရိယာ"), area(s.post)],
          [tr("Flood + recurring", "ရေလွှမ်းမှုနှင့် ထပ်တလဲလဲဖြစ်မှု"), area(s.flagged)],
          [tr("Share of paired cropland", "ရေလွှမ်းစိုက်ခင်းအချိုး"), pct(s.cropNew, s.pairedCrop)],
        ]
      : [
          [tr("Cropland NDVI", "စိုက်ခင်း NDVI"), val(s.postCrop, s.pairedCrop)],
          [tr("Change", "ပြောင်းလဲမှု"), val(s.postCrop - s.preCrop, s.pairedCrop)],
          [tr("Baseline NDVI", "အခြေခံ NDVI"), val(s.preCrop, s.pairedCrop)],
          [tr("All vegetation · Δ", "အပင်အားလုံး · Δ"), val(s.post - s.pre, s.valid)],
          [tr("Decline over 0.10", "၀.၁၀ ကျော်ကျဆင်း"), s.pairedCrop ? area(s.decline) : "—"],
          [tr("Gain over 0.10", "၀.၁၀ ကျော်တိုး"), s.pairedCrop ? area(s.gain) : "—"],
        ];
  const metrics = JSON.stringify({
    ...Object.fromEntries(pairs),
    paired_area_ha: s ? num(s.valid) : "—",
    paired_coverage: s ? pct(s.valid, s.area) : "—",
  });
  useEffect(() => {
    if (!scene) record(undefined);
    else record({ scope, kind, start, end, clip, bounds: scene.bounds, metrics: JSON.parse(metrics) });
  }, [scene, record, scope, kind, start, end, clip, metrics]);
  const trend = vegetationTrend(meta, ids).reverse();
  const legend = flood
    ? [
        [tr("New", "အသစ်"), "#ff7964"],
        [tr("Persistent", "ရှိပြီး"), "#42b3e3"],
        [tr("Receded", "ရေကျ"), "#ffc763"],
      ]
    : [
        [tr("Lower", "လျော့"), "#ed8765"],
        [tr("Within ±0.10", "±၀.၁၀ အတွင်း"), "#527074"],
        [tr("Higher", "တိုး"), "#42dca4"],
      ];
  return (
    <section className="panel min-w-0 overflow-hidden p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-xs font-semibold text-accent-strong">
            <Dish size={16} />
            NASA GIBS · VIIRS · {flood ? tr("3-day composite", "၃ ရက်") : tr("Monthly composite", "လစဉ်")}
          </p>
          <h2 className="mt-2 text-lg font-semibold">
            {flood
              ? tr("Flood extent & cropland exposure", "ရေလွှမ်းမှုနှင့် စိုက်ခင်း")
              : tr("Vegetation change", "အပင်အခြေအနေ ပြောင်းလဲမှု")}{" "}
            · {name}
          </h2>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          {[start, end].map((day, i) => {
            const change = (value: string) => (i ? setEnd : setStart)(value);
            const label = i ? tr("Observation", "လေ့လာရက်") : tr("Baseline", "အခြေခံရက်");
            return (
              <label key={i} className="grid gap-1 text-xs text-muted">
                {label}
                {custom ? (
                  <input
                    className="obs-select"
                    type={flood ? "date" : "month"}
                    min={flood ? "2025-06-24" : "2018-01"}
                    max={new Date().toISOString().slice(0, flood ? 10 : 7)}
                    value={day.slice(0, flood ? 10 : 7)}
                    onChange={(e) =>
                      change(e.target.value && !flood ? e.target.value + "-01" : e.target.value)
                    }
                  />
                ) : (
                  <select className="obs-select" value={day} onChange={(e) => change(e.target.value)}>
                    {dates.map((d) => (
                      <option key={d} value={d}>
                        {d.slice(0, flood ? 10 : 7)}
                      </option>
                    ))}
                  </select>
                )}
              </label>
            );
          })}
          <button
            className="obs-button"
            onClick={() => {
              if (custom) {
                setStart(defaultStart);
                setEnd(defaultEnd);
              }
              setCustom(!custom);
            }}
          >
            {custom ? tr("Saved dates", "သိမ်းထားသောရက်") : tr("Other dates", "အခြားရက်")}
          </button>
        </div>
      </div>
      <div className="mt-4 grid min-w-0 gap-5 lg:grid-cols-[1.12fr_1fr]">
        <div className="relative flex min-h-[380px] flex-col rounded-xl border border-line bg-panel-2 p-3 text-ink">
          <div className="flex justify-center gap-1 text-xs">
            {[tr("Before", "မတိုင်မီ"), tr("After", "နောက်ပိုင်း"), tr("Change", "ပြောင်းလဲမှု")].map(
              (v, i) => (
                <button
                  key={v}
                  className={
                    "rounded-md border px-3 py-2 transition-colors " +
                    (view === i
                      ? "border-accent-line bg-accent-soft text-accent-strong font-medium"
                      : "border-transparent bg-panel-3 text-muted hover:text-ink")
                  }
                  aria-pressed={view === i}
                  onClick={() => setView(i)}
                >
                  {v}
                </button>
              ),
            )}
          </div>
          <div className="relative my-3 min-h-[280px] flex-1">
            {scene ? (
              <canvas
                ref={canvas}
                aria-label={name + " " + kind}
                className={
                  "absolute inset-0 h-full w-full object-contain " +
                  (drawing ? "touch-none cursor-crosshair" : "")
                }
                onPointerDown={(e) => {
                  if (!drawing) return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  const [x, y] = position(e);
                  setRect([x, y, x, y]);
                }}
                onPointerMove={(e) => {
                  if (rect) {
                    const [x, y] = position(e);
                    setRect([rect[0], rect[1], x, y]);
                  }
                }}
                onPointerUp={finish}
                onPointerCancel={() => setRect(undefined)}
              />
            ) : (
              <p role="status" className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-muted">
                {!start || !end || start >= end
                  ? tr("Choose an earlier baseline.", "အခြေခံရက်ကို အရင်ရွေးပါ။")
                  : error
                    ? tr(
                        "No data for this selection. Clear the area or change dates.",
                        "ပုံမရှိပါ။ အခြားရက်ရွေးပါ။",
                      )
                    : tr("Reading satellite imagery…", "ဂြိုဟ်တုပုံ ဖတ်နေသည်…")}
              </p>
            )}
            {rect && (
              <div
                className="pointer-events-none absolute border-2 border-accent-line bg-accent-soft/40"
                style={{
                  left: Math.min(rect[0], rect[2]),
                  top: Math.min(rect[1], rect[3]),
                  width: Math.abs(rect[2] - rect[0]),
                  height: Math.abs(rect[3] - rect[1]),
                }}
              />
            )}
          </div>
          <div className="mb-2 flex flex-wrap items-center justify-center gap-3 text-xs">
            {scene && (
              <button
                className="rounded-md border border-line-strong bg-panel px-2.5 py-1 text-ink transition-colors hover:border-accent-line hover:text-accent-strong"
                aria-pressed={drawing}
                onClick={() => setDrawing(!drawing)}
              >
                {drawing
                  ? tr("Drag on map · Cancel", "မြေပုံတွင်ဆွဲပါ · ပယ်ဖျက်")
                  : tr("Select smaller area", "ဧရိယာသေးရွေးရန်")}
              </button>
            )}
            {clip && (
              <button
                className="text-accent-strong underline"
                onClick={() => {
                  setBox(undefined);
                  setDrawing(false);
                }}
              >
                {tr("Clear area", "ဧရိယာရှင်းရန်")}
              </button>
            )}
          </div>
          <div className="flex flex-wrap justify-center gap-3 text-xs">
            {view === 2
              ? legend.map(([label, color]) => (
                  <span key={label}>
                    <b style={{ color }}>●</b> {label}
                  </span>
                ))
              : flood
                ? tr(
                    "Blue · water   /   Yellow · recurring   /   Red · flood",
                    "အပြာ · ရေ / အဝါ · ထပ်ဖြစ် / အနီ · ရေလွှမ်း",
                  )
                : tr("Brown to green · lower to higher NDVI", "အညိုမှ အစိမ်း · NDVI နည်းမှ များ")}
          </div>
        </div>
        <div className="min-w-0 self-center">
          {clip && scene && (
            <p className="text-xs text-muted">
              {tr("Selected bounds", "ရွေးထားသော နယ်နိမိတ်")} · {scene.bounds.join(", ")}
            </p>
          )}
          <dl className="grid grid-cols-2 gap-x-3">
            {pairs.map(([label, value], i) => (
              <div key={label} className="border-b border-line py-3">
                <dt className="text-xs text-muted">{label}</dt>
                <dd
                  className={
                    "mt-1 font-semibold tabular-nums " +
                    (i < 2 ? "text-xl text-accent-strong" : "text-base")
                  }
                >
                  {value}
                </dd>
              </div>
            ))}
          </dl>
          {s && (
            <p className="mt-3 text-xs text-muted">
              {tr("Paired coverage", "နှစ်ရက်လုံးရရှိမှု")} · {pct(s.valid, s.area)} ·{" "}
              {tr("Cropland", "စိုက်ခင်း")} {num(s.pairedCrop)} / {num(s.crop)} ha
            </p>
          )}
          {!flood && !clip && (
            <div className="mt-4">
              <p className="text-xs">
                {tr("Cropland NDVI · monthly history", "စိုက်ခင်း NDVI · လစဉ်မှတ်တမ်း")}
              </p>
              <div className="mt-2 flex h-16 items-end gap-0.5">
                {trend.map((row) => (
                  <button
                    key={row.month}
                    title={row.month + " · " + (row.ndvi ?? "—")}
                    aria-label={row.month + " NDVI " + (row.ndvi ?? "—")}
                    className="flex-1 rounded-t-sm bg-agri hover:bg-accent"
                    style={{ height: Math.max(1, (row.ndvi ?? 0) * 100) + "%" }}
                    onClick={() => {
                      setCustom(true);
                      setEnd(row.month + "-01");
                      setStart(String(Number(row.month.slice(0, 4)) - 1) + row.month.slice(4) + "-01");
                    }}
                  />
                ))}
              </div>
              <p className="mt-1 flex justify-between text-xs text-muted">
                <span>{trend[0]?.month ?? "—"}</span>
                <span>{trend.at(-1)?.month ?? "—"}</span>
              </p>
            </div>
          )}
          {s && (
            <button
              className="obs-button mt-4"
              onClick={() => {
                const link = document.createElement("a");
                link.href = canvas.current!.toDataURL();
                link.download = [name, kind, start, end, view].join("-") + ".png";
                link.click();
              }}
            >
              <Download size={14} />
              {tr("Save map", "မြေပုံသိမ်းရန်")}
            </button>
          )}
        </div>
      </div>
      <details className="mt-4 text-xs leading-6 text-muted">
        <summary className="cursor-pointer">
          {tr("Sources & measurement", "ရင်းမြစ်နှင့် တိုင်းတာနည်း")} · 0.01° · MODIS IGBP{" "}
          {meta.cover.slice(0, 4)}
        </summary>
        <p>
          {flood
            ? tr(
                "New water includes every newly visible water class. Flood + recurring counts NASA classes 3 and 2 on the second date. Gray marks insufficient data. Transparent background is treated as no detected water. Areas use paired cells only.",
                "ရေအသစ်တွင် ရေတွေ့သည့်နေရာသစ်အားလုံးပါသည်။ ရေလွှမ်းမှုတွင် NASA အတန်း ၃ နှင့် ၂ ကို သုံးသည်။ မီးခိုးရောင်မှာ ဒေတာမပြည့်စုံပါ။",
              )
            : tr(
                "Area-weighted NDVI uses the midpoints of NASA colour bins. Differences use pixels visible in both months. The history uses each month’s visible cropland.",
                "NASA အရောင်အုပ်စု၏ အလယ်တန်ဖိုးဖြင့် ဧရိယာအလိုက်တွက်ပြီး နှစ်လလုံးမြင်ရသည့် နေရာများကို နှိုင်းယှဉ်သည်။",
              )}{" "}
          {tr(
            "Cropland uses the IGBP croplands class, excluding mosaics. Areas are estimates from a roughly 1 km grid.",
            "စိုက်ခင်းဧရိယာသည် IGBP စိုက်ခင်းအမျိုးအစားနှင့် ၁ ကီလိုမီတာခန့် ဇယားကို အသုံးပြုသည်။",
          )}
        </p>
        {[start, end].filter(Boolean).map((day, i) => (
          <a key={i} target="_blank" rel="noreferrer" className="mr-4 underline" href={gibsUrl(kind, day)}>
            {meta.layers[kind]} · {day}
          </a>
        ))}
      </details>
    </section>
  );
}
