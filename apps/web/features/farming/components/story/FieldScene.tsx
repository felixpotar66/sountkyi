"use client";

import { useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { fieldLocalShape, pointInPolygon2D } from "../../lib/geo";
import type { Boundary, CropId, ScenarioCrop } from "../../types";
import type { StoryScene } from "./Timeline2D";

interface CropStyle {
  height: number;
  stem: string;
  leaf: string;
  pod: string;
  flower?: string | undefined;
  bushy: boolean;
  pods: number;
}

const CROP_STYLE: Record<CropId, CropStyle> = {
  sesame: {
    height: 1.05,
    stem: "#4f7a50",
    leaf: "#709a63",
    pod: "#d3a23a",
    flower: "#f0c84b",
    bushy: false,
    pods: 3,
  },
  groundnut: {
    height: 0.46,
    stem: "#5a7d4c",
    leaf: "#6f9b63",
    pod: "#c5a06a",
    flower: "#f0c84b",
    bushy: true,
    pods: 2,
  },
  "green-gram": {
    height: 0.68,
    stem: "#47715a",
    leaf: "#79a96c",
    pod: "#9bc36f",
    flower: "#f4df8f",
    bushy: true,
    pods: 2,
  },
  "black-gram": {
    height: 0.78,
    stem: "#426b50",
    leaf: "#5e8f61",
    pod: "#57445f",
    flower: "#e9d88b",
    bushy: true,
    pods: 2,
  },
  chickpea: {
    height: 0.56,
    stem: "#5d8058",
    leaf: "#7da379",
    pod: "#d9b77c",
    flower: "#f2ece3",
    bushy: true,
    pods: 2,
  },
  "pigeon-pea": {
    height: 1.18,
    stem: "#496f4d",
    leaf: "#76a06f",
    pod: "#91b46f",
    flower: "#e7bc46",
    bushy: false,
    pods: 2,
  },
};

const DRY_STYLE: CropStyle = {
  height: 0.28,
  stem: "#9c845a",
  leaf: "#a4ad77",
  pod: "#ad9365",
  bushy: true,
  pods: 0,
};

function mulberry32(seed: number) {
  let state = seed;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(text: string): number {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function Plant({
  crop,
  position,
  scale,
  rotation,
}: {
  crop: ScenarioCrop;
  position: [number, number, number];
  scale: number;
  rotation: number;
}) {
  const isFallow = crop === "fallow" || crop === "undecided";
  const style = isFallow ? DRY_STYLE : CROP_STYLE[crop];
  const height = style.height * scale;
  const leafSize = 0.1 + height * 0.1;
  return (
    <group position={position} rotation={[0, rotation, 0]} scale={scale}>
      {isFallow ? (
        <>
          <mesh position={[0, height * 0.42, 0]}>
            <coneGeometry args={[0.055, height, 4]} />
            <meshStandardMaterial color={style.stem} roughness={1} />
          </mesh>
          <mesh position={[0.06, height * 0.3, 0.04]} rotation={[0.2, 0, -0.5]}>
            <coneGeometry args={[0.035, height * 0.7, 4]} />
            <meshStandardMaterial color={style.leaf} roughness={1} />
          </mesh>
        </>
      ) : (
        <>
          <mesh position={[0, height / 2, 0]}>
            <cylinderGeometry args={[0.018, 0.034, height, 5]} />
            <meshStandardMaterial color={style.stem} roughness={0.9} />
          </mesh>
          <mesh position={[0.055, height * 0.52, 0]} rotation={[0, 0, -0.5]} scale={[1, 0.42, 1]}>
            <sphereGeometry args={[leafSize, 6, 4]} />
            <meshStandardMaterial color={style.leaf} roughness={0.95} />
          </mesh>
          <mesh position={[-0.05, height * 0.68, 0.02]} rotation={[0, 0, 0.5]} scale={[1, 0.4, 1]}>
            <sphereGeometry args={[leafSize * 0.9, 6, 4]} />
            <meshStandardMaterial color={style.leaf} roughness={0.95} />
          </mesh>
          {style.bushy && (
            <mesh position={[0.01, height * 0.32, -0.04]} scale={[1.1, 0.38, 1.1]}>
              <sphereGeometry args={[0.14, 6, 4]} />
              <meshStandardMaterial color={style.leaf} roughness={0.95} />
            </mesh>
          )}
          {Array.from({ length: style.pods }).map((_, index) => (
            <mesh
              key={`pod-${index}`}
              position={[
                (index === 0 ? 0.09 : -0.09) * (index % 2 === 0 ? 1 : 1),
                height * (0.63 + index * 0.12),
                index % 2 === 0 ? 0.055 : -0.045,
              ]}
              rotation={[0.2, 0, index % 2 === 0 ? -0.35 : 0.45]}
            >
              <capsuleGeometry args={[0.027, 0.11, 3, 5]} />
              <meshStandardMaterial color={style.pod} roughness={0.85} />
            </mesh>
          ))}
          {style.flower && (
            <mesh position={[0.03, height * 0.94, 0.02]}>
              <sphereGeometry args={[0.038, 5, 4]} />
              <meshStandardMaterial color={style.flower} roughness={0.8} />
            </mesh>
          )}
        </>
      )}
    </group>
  );
}

function CropField({
  shape,
  crop,
  fieldWidth,
  fieldDepth,
  scale,
  sceneKey,
}: {
  shape: ReturnType<typeof fieldLocalShape>;
  crop: ScenarioCrop;
  fieldWidth: number;
  fieldDepth: number;
  scale: number;
  sceneKey: string;
}) {
  const plants = useMemo(() => {
    const isFallow = crop === "fallow" || crop === "undecided";
    const seed = hashString(`${crop}-${sceneKey}`);
    const random = mulberry32(seed);
    const positions: { position: [number, number, number]; scale: number; rotation: number }[] = [];
    const columns = isFallow ? 5 : 8;
    const rows = isFallow ? 4 : 6;
    const margin = 0.17;
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        const x =
          -fieldWidth / 2 + ((column + 0.5) / columns) * fieldWidth + (random() - 0.5) * 0.1;
        const z = -fieldDepth / 2 + ((row + 0.5) / rows) * fieldDepth + (random() - 0.5) * 0.09;
        const inside =
          pointInPolygon2D(x, z, shape.points) &&
          pointInPolygon2D(x + margin, z, shape.points) &&
          pointInPolygon2D(x - margin, z, shape.points) &&
          pointInPolygon2D(x, z + margin, shape.points) &&
          pointInPolygon2D(x, z - margin, shape.points);
        if (!inside) continue;
        positions.push({
          position: [x, 0.2, z],
          scale: (isFallow ? 0.65 : 0.72) + random() * 0.35,
          rotation: random() * Math.PI,
        });
        if (positions.length >= 48) return positions;
      }
    }
    return positions;
  }, [crop, fieldDepth, fieldWidth, sceneKey, shape.points]);

  return (
    <group>
      {plants.map((plant, index) => (
        <Plant
          key={`${crop}-${index}`}
          crop={crop}
          position={plant.position}
          scale={plant.scale * scale}
          rotation={plant.rotation}
        />
      ))}
    </group>
  );
}

/** Procedural soil grain for the field slab. Client-only (the scene is ssr:false). */
function makeSoilTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.fillStyle = "#7b6344";
  context.fillRect(0, 0, 128, 128);
  const random = mulberry32(9182);
  for (let index = 0; index < 900; index += 1) {
    context.fillStyle = random() > 0.5 ? "rgba(60,44,28,0.22)" : "rgba(190,160,110,0.18)";
    context.beginPath();
    context.arc(random() * 128, random() * 128, 0.5 + random() * 1.6, 0, Math.PI * 2);
    context.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 2);
  return texture;
}

function Rain({ reducedMotion }: { reducedMotion: boolean }) {
  const count = 110;
  const positions = useMemo(() => {
    const random = mulberry32(424242);
    const array = new Float32Array(count * 6);
    for (let index = 0; index < count; index += 1) {
      const x = (random() - 0.5) * 10;
      const y = random() * 5 + 0.5;
      const z = (random() - 0.5) * 8;
      array[index * 6] = x;
      array[index * 6 + 1] = y;
      array[index * 6 + 2] = z;
      array[index * 6 + 3] = x + 0.02;
      array[index * 6 + 4] = y - 0.18;
      array[index * 6 + 5] = z;
    }
    return array;
  }, []);
  const bufferRef = useRef<THREE.BufferAttribute>(null);

  useFrame((_, delta) => {
    if (reducedMotion) return;
    const attribute = bufferRef.current;
    if (!attribute) return;
    const array = attribute.array as Float32Array;
    for (let index = 0; index < count; index += 1) {
      const offset = index * 6;
      array[offset + 1] = (array[offset + 1] ?? 0) - delta * 2.7;
      array[offset + 4] = (array[offset + 4] ?? 0) - delta * 2.7;
      if ((array[offset + 1] ?? 0) < 0.2) {
        array[offset + 1] = 5.2;
        array[offset + 4] = 5.02;
      }
    }
    attribute.needsUpdate = true;
  });

  if (reducedMotion) return null;
  return (
    <lineSegments frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute ref={bufferRef} attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <lineBasicMaterial color="#9dc8d4" transparent opacity={0.62} />
    </lineSegments>
  );
}

function Diorama({
  boundary,
  scene,
  reducedMotion,
  layer,
}: {
  boundary: Boundary;
  scene: StoryScene;
  reducedMotion: boolean;
  layer: "field" | "terrain";
}) {
  const shapeData = useMemo(() => fieldLocalShape(boundary), [boundary]);
  const soilTexture = useMemo(() => makeSoilTexture(), []);
  const shape = useMemo(() => {
    const threeShape = new THREE.Shape();
    shapeData.points.forEach(([x, z], index) => {
      if (index === 0) threeShape.moveTo(x, -z);
      else threeShape.lineTo(x, -z);
    });
    threeShape.closePath();
    return threeShape;
  }, [shapeData.points]);
  const geometry = useMemo(
    () =>
      new THREE.ExtrudeGeometry(shape, {
        depth: 0.2,
        bevelEnabled: false,
        curveSegments: 1,
      }),
    [shape],
  );
  const edges = useMemo(() => new THREE.EdgesGeometry(geometry, 28), [geometry]);
  const cropScale = Math.max(0.8, Math.min(1.25, 8 / Math.max(shapeData.width, 3)));

  return (
    <group>
      <mesh
        geometry={geometry}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.01, 0]}
        receiveShadow
      >
        <meshStandardMaterial color="#7b6344" roughness={1} map={soilTexture} />
      </mesh>
      <lineSegments geometry={edges} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <lineBasicMaterial color="#f3ddaa" transparent opacity={0.55} />
      </lineSegments>
      <mesh
        geometry={geometry}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.18, 0]}
        scale={[1.035, 1, 1.035]}
      >
        <meshStandardMaterial color="#8b6847" roughness={1} />
      </mesh>
      <mesh
        geometry={geometry}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.37, 0]}
        scale={[1.075, 1, 1.075]}
      >
        <meshStandardMaterial color="#6a4c37" roughness={1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.58, 0]}>
        <circleGeometry args={[5.8, 64]} />
        <meshBasicMaterial color="#3b2b1c" transparent opacity={0.13} />
      </mesh>
      <CropField
        shape={shapeData}
        crop={scene.crop}
        fieldWidth={shapeData.width * 0.92}
        fieldDepth={shapeData.depth * 0.92}
        scale={cropScale}
        sceneKey={scene.key}
      />
      {layer === "terrain" && (
        <gridHelper args={[12, 24, "#8a9a7d", "#c9c2ae"]} position={[0, -0.55, 0]} />
      )}
      {scene.season === "monsoon" && <Rain reducedMotion={reducedMotion} />}
    </group>
  );
}

export function FieldScene({
  boundary,
  scenes,
  activeIndex,
  reducedMotion,
  ariaLabel,
  layer = "field",
}: {
  boundary: Boundary;
  scenes: StoryScene[];
  activeIndex: number;
  reducedMotion: boolean;
  ariaLabel: string;
  layer?: "field" | "terrain";
}) {
  const scene = scenes[Math.min(activeIndex, scenes.length - 1)] ?? scenes[0];
  if (!scene) return null;
  return (
    <div className="story-canvas-wrap" role="img" aria-label={ariaLabel}>
      <Canvas
        dpr={[1, 1.5]}
        camera={{ position: [12, 11, 14], fov: 48, near: 0.1, far: 100 }}
        gl={{ alpha: true, antialias: true, powerPreference: "low-power" }}
        style={{ background: "transparent" }}
      >
        <ambientLight intensity={0.9} />
        <directionalLight position={[7, 9, 5]} intensity={1.55} color="#fff2d3" />
        <directionalLight position={[-6, 4, -5]} intensity={0.45} color="#d5e4d5" />
        <Diorama boundary={boundary} scene={scene} reducedMotion={reducedMotion} layer={layer} />
        <OrbitControls
          enablePan={false}
          minDistance={6}
          maxDistance={30}
          minPolarAngle={0.38}
          maxPolarAngle={Math.PI / 2.15}
          target={[0, 0.45, 0]}
          enableDamping
          dampingFactor={0.08}
          makeDefault
        />
      </Canvas>
    </div>
  );
}
