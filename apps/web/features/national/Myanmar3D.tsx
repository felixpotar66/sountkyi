"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Html, OrbitControls } from "@react-three/drei";
import { Color, ExtrudeGeometry, Path, Shape, Vector2, type Group } from "three";
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from "geojson";
import type { NationalPredictions } from "@/lib/data/types";
import { rampColor } from "./NationalWidgets";
import type { NationalMetric } from "./metrics";

type Props = {
  geojson: FeatureCollection;
  predictions: NationalPredictions;
  metric: NationalMetric;
  selected: string;
  onSelect: (id: string) => void;
  reducedMotion: boolean;
  onContextLost: () => void;
};

function polygons(geometry: Polygon | MultiPolygon): number[][][][] {
  return geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
}

function RegionMesh({ feature, prediction, value, metric, selected, onSelect, onPoint, reducedMotion }: {
  feature: Feature<Polygon | MultiPolygon>;
  prediction: NationalPredictions["regions"][number];
  value: number;
  metric: NationalMetric;
  selected: boolean;
  onSelect: (id: string) => void;
  onPoint: (id: string) => void;
  reducedMotion: boolean;
}) {
  const id = feature.properties?.id as string;
  const [hover, setHover] = useState(false);
  const group = useRef<Group>(null);
  const height = 0.14 + value / 100 * 0.65;
  const geometries = useMemo(() => polygons(feature.geometry).map((rings) => {
    const [outer, ...holes] = rings;
    const shape = new Shape(outer.map(([lon, lat]) => new Vector2((lon - 96) * 1.04, (lat - 21) * 1.04)));
    for (const hole of holes) shape.holes.push(new Path(hole.map(([lon, lat]) => new Vector2((lon - 96) * 1.04, (lat - 21) * 1.04))));
    return new ExtrudeGeometry(shape, { depth: height, bevelEnabled: true, bevelSegments: 1, steps: 1, bevelSize: 0.018, bevelThickness: 0.018, curveSegments: 1 });
  }), [feature.geometry, height]);
  useEffect(() => () => geometries.forEach((geometry) => geometry.dispose()), [geometries]);
  useFrame((_, delta) => {
    if (group.current) group.current.position.y += ((selected ? 0.22 : hover ? 0.1 : 0) - group.current.position.y) * Math.min(1, reducedMotion ? 1 : delta * 8);
  });
  const color = rampColor(value, metric === "crop" ? "crop" : "hazard");
  const display = selected || hover ? new Color(color).lerp(new Color("#d7ff9e"), 0.23) : color;
  return (
    <group ref={group}>
      {geometries.map((geometry, index) => (
        <mesh
          geometry={geometry}
          rotation={[-Math.PI / 2, 0, 0]}
          key={index}
          castShadow
          receiveShadow
          onClick={(event) => { event.stopPropagation(); onSelect(id); }}
          onPointerOver={(event) => { event.stopPropagation(); setHover(true); onPoint(id); document.body.style.cursor = "pointer"; }}
          onPointerOut={() => { setHover(false); onPoint(""); document.body.style.cursor = "default"; }}
        >
          <meshStandardMaterial color={display} roughness={0.48} metalness={0.28} emissive={color} emissiveIntensity={selected || hover ? 0.28 : 0.075} />
        </mesh>
      ))}
      {(selected || hover) && (
        <Html position={[(prediction.id === "shan" ? 98 : feature.properties?.label?.[0] ?? 96) - 96, height + 0.48, -((feature.properties?.label?.[1] ?? 21) - 21) * 1.04]} center zIndexRange={[8, 0]} style={{ pointerEvents: "none" }}>
          <div className="myanmar-3d-label">{prediction.name}<span>{value.toFixed(1)} / 100</span></div>
        </Html>
      )}
    </group>
  );
}

function Atmosphere({ reducedMotion }: { reducedMotion: boolean }) {
  const points = useRef<Group>(null);
  const positions = useMemo(() => new Float32Array(Array.from({ length: 240 }, (_, index) => {
    const n = index + 1;
    return [Math.sin(n * 127.1) * 13, ((n * 0.7919) % 1) * 7 - 0.5, Math.cos(n * 311.7) * 13][index % 3];
  })), []);
  useFrame((_, delta) => {
    if (points.current && !reducedMotion) points.current.rotation.y += delta * 0.012;
  });
  return (
    <>
      <group ref={points}>
        <points>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[positions, 3]} />
          </bufferGeometry>
          <pointsMaterial color="#a3dca1" size={0.026} transparent opacity={0.4} sizeAttenuation />
        </points>
      </group>
      {[7.6, 8.2].map((radius) => (
        <mesh key={radius} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.22, 0]}>
          <ringGeometry args={[radius, radius + 0.007, 100]} />
          <meshBasicMaterial color="#61987a" transparent opacity={0.25} />
        </mesh>
      ))}
      <gridHelper args={[24, 24, "#314d3f", "#233b31"]} position={[0, -0.24, 0]} />
    </>
  );
}

export function Myanmar3D({ geojson, predictions, metric, selected, onSelect, reducedMotion, onContextLost }: Props) {
  const [pointed, setPointed] = useState("");
  return (
    <Canvas
      shadows
      camera={{ position: [0, 11.5, 17], fov: 37, near: 0.1, far: 70 }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      dpr={[1, 1.6]}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener("webglcontextlost", onContextLost, { once: true });
      }}
      aria-label="Interactive three-dimensional map of Myanmar. Select a state or region."
    >
      <ambientLight intensity={1.1} />
      <directionalLight position={[-6, 14, 7]} intensity={2.8} color="#e9ffd2" castShadow shadow-mapSize={[1024, 1024]} />
      <directionalLight position={[9, 3, -8]} intensity={1.5} color="#70c9d6" />
      <Atmosphere reducedMotion={reducedMotion} />
      <group position={[0, -0.2, 0]}>
        {geojson.features.flatMap((feature) => {
          const id = String(feature.properties?.id ?? "");
          const prediction = predictions.regions.find((region) => region.id === id);
          if (!prediction || (feature.geometry.type !== "Polygon" && feature.geometry.type !== "MultiPolygon")) return [];
          const value = metric === "crop" ? prediction.crop.cci : metric === "pest" ? prediction.pest.score : prediction.hazard[metric].score;
          return <RegionMesh key={id} feature={feature as Feature<Polygon | MultiPolygon>} prediction={prediction} value={value} metric={metric} selected={selected === id} onSelect={onSelect} onPoint={setPointed} reducedMotion={reducedMotion} />;
        })}
      </group>
      <OrbitControls makeDefault target={[0, 0, 0]} enablePan={false} enableDamping dampingFactor={0.06} minDistance={8} maxDistance={28} minPolarAngle={0.35} maxPolarAngle={1.4} autoRotate={!reducedMotion && !pointed && !selected} autoRotateSpeed={0.3} />
    </Canvas>
  );
}
