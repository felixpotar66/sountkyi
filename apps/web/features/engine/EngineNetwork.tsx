"use client";

import { useEffect, useRef } from "react";
import { EARTHNET, type EarthNetPrediction, type EarthNetTask } from "@/lib/ai/earthnet";

export function EngineNetwork({ prediction, activeTask }: { prediction: EarthNetPrediction; activeTask: EarthNetTask }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    const draw = (time: number) => {
      const rect = canvas.getBoundingClientRect();
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      const width = Math.max(320, rect.width);
      const height = Math.max(340, rect.height);
      if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
      }
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);
      const styles = getComputedStyle(canvas);
      const accent = styles.getPropertyValue("--accent-strong").trim() || "#63d7c6";
      const agri = styles.getPropertyValue("--agri-strong").trim() || "#93db7d";
      const faint = styles.getPropertyValue("--faint").trim() || "#71858a";
      const activeTaskIndex = (EARTHNET.outputs as EarthNetTask[]).indexOf(activeTask);
      const positions = prediction.activations.map((values, layer) => values.map((_, index) => ({
        x: width * [0.18, 0.40, 0.62, 0.81][layer],
        y: 46 + (index + 0.5) * (height - 84) / values.length,
      })));
      const flowing: { x: number; y: number; tx: number; ty: number }[][] = [];
      EARTHNET.layers.forEach((layer, layerIndex) => {
        const previous = positions[layerIndex];
        const next = positions[layerIndex + 1];
        const paths: { x: number; y: number; tx: number; ty: number }[] = [];
        layer.weights.forEach((weights, target) => {
          weights.forEach((weight, source) => {
            const a = previous[source];
            const b = next[target];
            const selected = layerIndex !== 2 || target === activeTaskIndex;
            const strength = Math.min(0.2, Math.abs(weight * prediction.activations[layerIndex][source]) * 0.035);
            context.strokeStyle = accent;
            context.globalAlpha = selected ? 0.018 + strength : 0.008;
            context.lineWidth = selected ? 0.65 : 0.35;
            context.beginPath();
            context.moveTo(a.x, a.y);
            context.lineTo(b.x, b.y);
            context.stroke();
            if (selected && paths.length < 650 && Math.abs(weight) > 0.08) paths.push({ x: a.x, y: a.y, tx: b.x, ty: b.y });
          });
        });
        flowing.push(paths);
      });
      context.globalAlpha = 1;
      prediction.activations.forEach((values, layer) => {
        const max = Math.max(1, ...values.map((value) => Math.abs(value)));
        values.forEach((value, index) => {
          const point = positions[layer][index];
          const intensity = layer === 0 ? Math.max(0.12, (value + 3) / 6) : Math.max(0.08, value / max);
          const selected = layer !== 3 || index === activeTaskIndex;
          context.beginPath();
          context.arc(point.x, point.y, layer === 3 ? (selected ? 6 : 3.5) : layer === 0 ? 2.5 : 2.3, 0, Math.PI * 2);
          context.fillStyle = layer === 3 && selected ? agri : accent;
          context.globalAlpha = selected ? 0.28 + intensity * 0.72 : 0.2;
          context.shadowColor = accent;
          context.shadowBlur = selected && intensity > 0.6 ? 9 : 0;
          context.fill();
        });
      });
      context.shadowBlur = 0;
      context.globalAlpha = 1;
      context.font = "9px var(--font-mono), monospace";
      context.fillStyle = faint;
      context.textAlign = "right";
      EARTHNET.feature_specs.forEach((feature, index) => context.fillText(feature.key, positions[0][index].x - 10, positions[0][index].y + 3));
      context.textAlign = "left";
      context.font = "10px var(--font-mono), monospace";
      EARTHNET.outputs.forEach((task, index) => {
        context.globalAlpha = task === activeTask ? 1 : 0.6;
        context.fillStyle = task === activeTask ? agri : faint;
        const value = prediction.scores[task];
        context.fillText(`${task.replace("_t_ha", "")} ${value.toFixed(task === "yield_t_ha" ? 2 : 1)}`, positions[3][index].x + 12, positions[3][index].y + 3);
      });
      if (!reduced) {
        flowing.forEach((paths, layer) => paths.forEach((path, index) => {
          if (index % 17 !== layer) return;
          const phase = (time / 1900 + index * 0.113) % 1;
          context.globalAlpha = 0.5 * Math.sin(Math.PI * phase);
          context.fillStyle = agri;
          context.beginPath();
          context.arc(path.x + (path.tx - path.x) * phase, path.y + (path.ty - path.y) * phase, 1.5, 0, Math.PI * 2);
          context.fill();
        }));
        context.globalAlpha = 1;
        frame = requestAnimationFrame(draw);
      }
    };
    const observer = new ResizeObserver(() => { if (reduced) draw(0); });
    observer.observe(canvas);
    draw(0);
    return () => { cancelAnimationFrame(frame); observer?.disconnect(); };
  }, [prediction, activeTask]);
  return <canvas ref={canvasRef} className="engine-network-canvas" role="img" aria-label={`Live EarthNet activations and learned connections. ${activeTask} output is highlighted.`} />;
}
