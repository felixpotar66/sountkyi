"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import {
  atlasValue,
  projectAtlas,
  regionPolygons,
  type AtlasLayer,
  type RegionClimate,
  type RegionFeature,
} from "../../lib/atlas";
import type { Language } from "../../types";
import { usePrefs } from "@/stores/prefs";

export interface MyanmarAtlas3DProps {
  features: RegionFeature[];
  regions: RegionClimate[];
  selectedIso: string;
  onSelectRegion: (iso: string) => void;
  layer: AtlasLayer;
  month: number;
  reducedMotion: boolean;
  language: Language;
  onPointRegion?: (iso: string | null) => void;
  onContextLost?: () => void;
}

interface AtlasPalette {
  base: string;
  selected: string;
  hover: string;
  edge: string;
  ground: string;
  grid: string;
}

const FALLBACK_PALETTE: AtlasPalette = {
  base: "#6fa58d",
  selected: "#3b681b",
  hover: "#036e9d",
  edge: "#213029",
  ground: "#e8efe9",
  grid: "#dce4dc",
};

const PALETTE_VARS: [keyof AtlasPalette, string][] = [
  ["base", "--atlas-color-base"],
  ["selected", "--atlas-color-selected"],
  ["hover", "--atlas-color-hover"],
  ["edge", "--atlas-color-edge"],
  ["ground", "--atlas-color-ground"],
  ["grid", "--atlas-color-grid"],
];

/** Called only from an effect, so all DOM access stays out of render. */
function readPalette(): AtlasPalette {
  if (typeof document === "undefined") return FALLBACK_PALETTE;
  const computed = getComputedStyle(document.querySelector(".nasa-scope") ?? document.documentElement);
  const palette: AtlasPalette = { ...FALLBACK_PALETTE };
  PALETTE_VARS.forEach(([key, cssVar]) => {
    const value = computed.getPropertyValue(cssVar).trim();
    // Tailwind v4 themes expose `oklch(...)` for some tokens; THREE.Color
    // cannot parse those, so keep the hex fallback in that case.
    if (value && !value.startsWith("oklch(")) palette[key] = value;
  });
  return palette;
}

function climateAmount(value: number | null, layer: AtlasLayer): number {
  if (value === null) return 0.5;
  if (layer === "PRECTOTCORR") return Math.max(0, Math.min(1, value / 10));
  if (layer === "T2M") return Math.max(0, Math.min(1, (value - 10) / 25));
  return Math.max(0, Math.min(1, value));
}

interface AtlasRegionProps {
  feature: RegionFeature;
  region: RegionClimate | undefined;
  selected: boolean;
  hovered: boolean;
  onSelectRegion: (iso: string) => void;
  onHover: (iso: string | null) => void;
  layer: AtlasLayer;
  month: number;
  reducedMotion: boolean;
  palette: AtlasPalette;
}

function AtlasRegion({
  feature,
  region,
  selected,
  hovered,
  onSelectRegion,
  onHover,
  layer,
  month,
  reducedMotion,
  palette,
}: AtlasRegionProps) {
  const iso = feature.properties.shapeISO;
  const groupRef = useRef<THREE.Group>(null);
  const materialRef = useRef<THREE.MeshStandardMaterial>(null);
  const invalidate = useThree((state) => state.invalidate);

  const geometry = useMemo(() => {
    const shapes: THREE.Shape[] = [];
    for (const polygon of regionPolygons(feature, 0.012)) {
      const outer = polygon[0];
      if (!outer) continue;
      const shape = new THREE.Shape();
      outer.forEach((point, index) => {
        const [x, z] = projectAtlas(point);
        if (index === 0) shape.moveTo(x, -z);
        else shape.lineTo(x, -z);
      });
      shape.closePath();
      for (const ring of polygon.slice(1)) {
        const path = new THREE.Path();
        ring.forEach((point, index) => {
          const [x, z] = projectAtlas(point);
          if (index === 0) path.moveTo(x, -z);
          else path.lineTo(x, -z);
        });
        path.closePath();
        shape.holes.push(path);
      }
      shapes.push(shape);
    }
    return new THREE.ExtrudeGeometry(shapes, {
      depth: 0.42,
      bevelEnabled: true,
      bevelSegments: 1,
      steps: 1,
      bevelSize: 0.018,
      bevelThickness: 0.025,
    });
  }, [feature]);

  const edges = useMemo(() => new THREE.EdgesGeometry(geometry, 30), [geometry]);

  useEffect(
    () => () => {
      geometry.dispose();
      edges.dispose();
    },
    [geometry, edges],
  );

  const amount = climateAmount(atlasValue(region, layer, month), layer);
  const target = useMemo(() => {
    const color = new THREE.Color(selected ? palette.selected : palette.base);
    if (hovered) return new THREE.Color(palette.selected);
    return selected ? color : color.lerp(new THREE.Color(palette.hover), amount * 0.5);
  }, [selected, hovered, palette, amount]);

  useFrame((_, delta) => {
    const positionFactor = reducedMotion ? 1 : Math.min(1, delta * 8);
    const colorFactor = reducedMotion ? 1 : Math.min(1, delta * 5);
    const group = groupRef.current;
    if (group) {
      group.position.y = THREE.MathUtils.lerp(
        group.position.y,
        selected ? 0.32 : hovered ? 0.16 : 0,
        positionFactor,
      );
    }
    const material = materialRef.current;
    if (material) material.color.lerp(target, colorFactor);
  });

  // With a demand-driven render loop there is no continuous frame to animate
  // on, so snap to the target and request one frame on discrete changes.
  useEffect(() => {
    if (!reducedMotion) return;
    const group = groupRef.current;
    if (group) group.position.y = selected ? 0.32 : hovered ? 0.16 : 0;
    const material = materialRef.current;
    if (material) material.color.copy(target);
    invalidate();
  }, [reducedMotion, selected, hovered, target, invalidate]);

  return (
    <group ref={groupRef} rotation={[-Math.PI / 2, 0, 0]}>
      <mesh
        name={`atlas-region-${iso}`}
        userData={{ iso }}
        geometry={geometry}
        onClick={(event) => {
          event.stopPropagation();
          if (event.delta < 6) onSelectRegion(iso);
        }}
        onPointerOver={(event) => {
          event.stopPropagation();
          onHover(iso);
        }}
        onPointerOut={() => onHover(null)}
      >
        <meshStandardMaterial ref={materialRef} color={palette.base} roughness={0.85} />
      </mesh>
      <lineSegments geometry={edges}>
        <lineBasicMaterial
          color={selected || hovered ? palette.hover : palette.edge}
          transparent
          opacity={selected || hovered ? 1 : 0.72}
        />
      </lineSegments>
    </group>
  );
}

interface AtlasWorldProps {
  onPointRegion?: (iso: string | null) => void;
  features: RegionFeature[];
  regions: RegionClimate[];
  selectedIso: string;
  onSelectRegion: (iso: string) => void;
  layer: AtlasLayer;
  month: number;
  reducedMotion: boolean;
  palette: AtlasPalette;
}

function AtlasWorld({
  onPointRegion,
  features,
  regions,
  selectedIso,
  onSelectRegion,
  layer,
  month,
  reducedMotion,
  palette,
}: AtlasWorldProps) {
  const [hovered, setHovered] = useState<string | null>(null);

  return (
    <>
      <color attach="background" args={[palette.ground]} />
      <fog attach="fog" args={[palette.ground, 30, 90]} />
      <hemisphereLight args={[palette.ground, palette.base, 0.9]} />
      <ambientLight intensity={0.55} />
      <directionalLight position={[8, 14, 6]} intensity={1.2} />

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.32, 0]} receiveShadow>
        <planeGeometry args={[120, 120]} />
        <meshStandardMaterial color={palette.ground} roughness={1} />
      </mesh>
      {[7, 11, 16].map((radius) => (
        <mesh key={radius} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.3, 0]}>
          <ringGeometry args={[radius, radius + 0.03, 128]} />
          <meshBasicMaterial color={palette.grid} transparent opacity={0.28} />
        </mesh>
      ))}
      <gridHelper
        args={[44, 44, palette.grid, palette.grid]}
        position={[0, -0.31, 0]}
        onUpdate={(grid) => {
          const materials = Array.isArray(grid.material) ? grid.material : [grid.material];
          materials.forEach((material) => {
            material.transparent = true;
            material.opacity = 0.22;
          });
        }}
      />

      {features.map((feature) => {
        const iso = feature.properties.shapeISO;
        return (
          <AtlasRegion
            key={iso}
            feature={feature}
            region={regions.find((entry) => entry.iso === iso)}
            selected={iso === selectedIso}
            hovered={iso === hovered}
            onSelectRegion={onSelectRegion}
            onHover={(value) => {
              setHovered(value);
              onPointRegion?.(value);
            }}
            layer={layer}
            month={month}
            reducedMotion={reducedMotion}
            palette={palette}
          />
        );
      })}

      <OrbitControls
        makeDefault
        target={[0, 0, 3.7]}
        enablePan={false}
        minDistance={8}
        maxDistance={46}
        maxPolarAngle={Math.PI / 2.05}
      />
    </>
  );
}

export function MyanmarAtlas3D(props: MyanmarAtlas3DProps) {
  const { features, regions, selectedIso, onSelectRegion, layer, month, reducedMotion, onContextLost } =
    props;

  const theme = usePrefs((s) => s.theme);
  const [palette, setPalette] = useState<AtlasPalette>(FALLBACK_PALETTE);
  const contextCleanup = useRef<(() => void) | null>(null);

  useEffect(() => {
    // Read after the theme attribute has been applied to <html>.
    const frame = requestAnimationFrame(() => setPalette(readPalette()));
    return () => cancelAnimationFrame(frame);
  }, [theme]);

  useEffect(
    () => () => {
      contextCleanup.current?.();
      contextCleanup.current = null;
    },
    [],
  );

  return (
    <div className="atlas-scene-canvas" style={{ touchAction: "none" }}>
      <Canvas
        dpr={[1, 1.5]}
        camera={{ position: [0, 23.5, 24], fov: 40, near: 0.1, far: 200 }}
        frameloop={reducedMotion ? "demand" : "always"}
        gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1;
          contextCleanup.current?.();
          const canvas = gl.domElement;
          const handler: EventListener = () => onContextLost?.();
          canvas.addEventListener("webglcontextlost", handler);
          contextCleanup.current = () => canvas.removeEventListener("webglcontextlost", handler);
        }}
      >
        <AtlasWorld
          onPointRegion={props.onPointRegion}
          features={features}
          regions={regions}
          selectedIso={selectedIso}
          onSelectRegion={onSelectRegion}
          layer={layer}
          month={month}
          reducedMotion={reducedMotion}
          palette={palette}
        />
      </Canvas>
    </div>
  );
}
