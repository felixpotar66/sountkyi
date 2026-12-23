import Image from "next/image";
import type { JSX } from "react";
import type { CropId } from "../types";
const greenGram = "/data/farmer/img/green-gram.jpg";
const blackGram = "/data/farmer/img/black-gram.jpg";
const chickpea = "/data/farmer/img/chickpea.jpg";
const groundnut = "/data/farmer/img/groundnut.jpg";
const sesame = "/data/farmer/img/sesame.jpg";
const pigeonPea = "/data/farmer/img/pigeon-pea.jpg";

const cropPhotos: Record<CropId, string> = {
  "green-gram": greenGram,
  "black-gram": blackGram,
  chickpea,
  groundnut,
  sesame,
  "pigeon-pea": pigeonPea,
};

// These are thumbnails; tell the optimizer the real rendered size so it serves
// a small WebP instead of the full 816x816 JPEG.
const artSizes = { xs: "34px", sm: "52px", md: "84px", lg: "112px" } as const;

export type CropArt = CropId | "fallow" | "undecided";

interface CropIllustrationProps {
  crop: CropArt;
  className?: string | undefined;
  size?: "xs" | "sm" | "md" | "lg" | undefined;
}

const leaves = (
  <>
    <ellipse cx="38" cy="55" rx="8" ry="3.6" fill="#6f9b6d" transform="rotate(-34 38 55)" />
    <ellipse cx="82" cy="58" rx="8" ry="3.6" fill="#6f9b6d" transform="rotate(34 82 58)" />
    <ellipse cx="42" cy="67" rx="7.5" ry="3.4" fill="#89ad7e" transform="rotate(-20 42 67)" />
    <ellipse cx="78" cy="69" rx="7.5" ry="3.4" fill="#89ad7e" transform="rotate(20 78 69)" />
  </>
);

function SesameArt() {
  return (
    <>
      <circle cx="60" cy="47" r="35" fill="#f2ead7" />
      <ellipse cx="60" cy="86" rx="38" ry="7" fill="#dcc8a5" />
      <path
        d="M47 82c-1-14 0-28 3-45M60 82c0-16 0-30 2-47M73 82c1-14 0-28-3-44"
        stroke="#477256"
        strokeWidth="2.4"
        strokeLinecap="round"
        fill="none"
      />
      {leaves}
      <ellipse cx="49" cy="34" rx="3.4" ry="5" fill="#e5b84b" transform="rotate(-18 49 34)" />
      <ellipse cx="59" cy="30" rx="3.4" ry="5" fill="#e5b84b" transform="rotate(8 59 30)" />
      <ellipse cx="70" cy="34" rx="3.4" ry="5" fill="#e5b84b" transform="rotate(24 70 34)" />
      <ellipse cx="55" cy="43" rx="3" ry="4" fill="#d3a23a" transform="rotate(-12 55 43)" />
      <ellipse cx="65" cy="41" rx="3" ry="4" fill="#d3a23a" transform="rotate(16 65 41)" />
      <path
        d="M24 82c4-2 7-2 11 0M85 82c4-2 7-2 11 0"
        stroke="#bca77f"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </>
  );
}

function GroundnutArt() {
  return (
    <>
      <circle cx="60" cy="47" r="35" fill="#f2ead7" />
      <ellipse cx="60" cy="82" rx="37" ry="8" fill="#c8ae83" />
      <path d="M40 80c3-13 11-21 20-21s17 8 20 21" fill="#6f9b6d" opacity=".22" />
      <ellipse cx="47" cy="64" rx="13" ry="9" fill="#79a574" transform="rotate(-18 47 64)" />
      <ellipse cx="73" cy="64" rx="13" ry="9" fill="#79a574" transform="rotate(18 73 64)" />
      <ellipse cx="60" cy="55" rx="16" ry="10" fill="#6c9567" />
      <circle cx="48" cy="52" r="3.2" fill="#f1c94d" />
      <circle cx="61" cy="48" r="3.2" fill="#f1c94d" />
      <circle cx="72" cy="52" r="3.2" fill="#f1c94d" />
      <path
        d="M49 73v9M57 74v10M66 74v9M73 72v8"
        stroke="#a18156"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <circle cx="49" cy="84" r="2.8" fill="#b48f61" />
      <circle cx="57" cy="86" r="2.8" fill="#b48f61" />
      <circle cx="66" cy="85" r="2.8" fill="#b48f61" />
    </>
  );
}

function GreenGramArt() {
  return (
    <>
      <circle cx="60" cy="47" r="35" fill="#f2ead7" />
      <ellipse cx="60" cy="86" rx="38" ry="7" fill="#dcc8a5" />
      <path
        d="M48 84c1-16 4-28 10-38M66 84c-1-13-1-24 4-35M56 84c0-11 1-19 3-26"
        stroke="#477256"
        strokeWidth="2.2"
        strokeLinecap="round"
        fill="none"
      />
      {leaves}
      <path d="M37 58c-4 10-3 17 4 21 5-5 4-13-4-21Z" fill="#8ab86b" />
      <path d="M82 58c4 10 3 17-4 21-5-5-4-13 4-21Z" fill="#8ab86b" />
      <path d="M70 48c4 8 3 15-3 19-4-4-3-11 3-19Z" fill="#a1c87e" />
      <circle cx="45" cy="78" r="2" fill="#6e9b58" />
      <circle cx="52" cy="80" r="2" fill="#6e9b58" />
      <circle cx="45" cy="83" r="2" fill="#6e9b58" />
    </>
  );
}

function BlackGramArt() {
  return (
    <>
      <circle cx="60" cy="47" r="35" fill="#f2ead7" />
      <ellipse cx="60" cy="86" rx="38" ry="7" fill="#d9c4a0" />
      <path
        d="M50 84c0-17 1-30 5-43M64 84c0-19 1-31 6-45M57 84c-2-13-2-24 0-34"
        stroke="#426a4e"
        strokeWidth="2.3"
        strokeLinecap="round"
        fill="none"
      />
      {leaves}
      <path d="M42 49c-4 12 0 20 8 23 4-7 1-16-8-23Z" fill="#5d8b62" />
      <path d="M76 47c4 12 1 21-7 24-4-7-1-16 7-24Z" fill="#5d8b62" />
      <ellipse cx="77" cy="62" rx="3.8" ry="8" fill="#5b4a68" transform="rotate(24 77 62)" />
      <ellipse cx="66" cy="72" rx="3.5" ry="7.5" fill="#705778" transform="rotate(-18 66 72)" />
      <ellipse cx="50" cy="57" rx="3" ry="6.5" fill="#5b4a68" transform="rotate(-30 50 57)" />
      <circle cx="42" cy="80" r="2" fill="#8f7a62" />
      <circle cx="48" cy="83" r="2" fill="#8f7a62" />
    </>
  );
}

function ChickpeaArt() {
  return (
    <>
      <circle cx="60" cy="47" r="35" fill="#f2ead7" />
      <ellipse cx="60" cy="86" rx="38" ry="7" fill="#dcc8a5" />
      <path
        d="M50 84c0-15 2-27 6-39M66 84c-1-17 0-29 3-41M58 84c-1-11 0-20 2-27"
        stroke="#5f845e"
        strokeWidth="2"
        strokeLinecap="round"
        fill="none"
      />
      <g stroke="#7da379" strokeWidth="1.6" strokeLinecap="round">
        <path d="M52 55c6-2 8-5 9-9M55 63c7-1 10-3 12-8M64 51c6-2 8-4 10-8M68 60c6-1 8-3 10-6M45 63c5-1 8-3 10-6" />
      </g>
      <g fill="#6f9b6d">
        <ellipse cx="49" cy="58" rx="3.2" ry="1.9" transform="rotate(-28 49 58)" />
        <ellipse cx="60" cy="63" rx="3.2" ry="1.9" transform="rotate(-15 60 63)" />
        <ellipse cx="70" cy="55" rx="3.2" ry="1.9" transform="rotate(-20 70 55)" />
        <ellipse cx="60" cy="47" rx="3.2" ry="1.9" transform="rotate(20 60 47)" />
      </g>
      <circle cx="52" cy="49" r="3.2" fill="#d9b77c" />
      <circle cx="64" cy="43" r="3" fill="#d9b77c" />
      <circle cx="74" cy="49" r="2.8" fill="#d9b77c" />
      <circle cx="47" cy="43" r="2.2" fill="#f3e6e0" />
    </>
  );
}

function PigeonPeaArt() {
  return (
    <>
      <circle cx="60" cy="47" r="35" fill="#f2ead7" />
      <ellipse cx="60" cy="86" rx="38" ry="7" fill="#dcc8a5" />
      <path
        d="M59 84V36M59 54c-8-6-14-12-16-20M59 61c8-6 14-12 17-21M59 48c-6-4-10-9-12-15M59 70c-7-4-12-9-15-15"
        stroke="#477256"
        strokeWidth="2.2"
        strokeLinecap="round"
        fill="none"
      />
      <g fill="#7fa77a">
        <ellipse cx="44" cy="36" rx="7" ry="3" transform="rotate(-30 44 36)" />
        <ellipse cx="75" cy="41" rx="7" ry="3" transform="rotate(28 75 41)" />
        <ellipse cx="47" cy="52" rx="6.5" ry="2.8" transform="rotate(-20 47 52)" />
        <ellipse cx="73" cy="55" rx="6.5" ry="2.8" transform="rotate(24 73 55)" />
        <ellipse cx="76" cy="30" rx="5" ry="2.6" transform="rotate(20 76 30)" />
      </g>
      <circle cx="41" cy="30" r="2.6" fill="#e8b84b" />
      <circle cx="50" cy="28" r="2.4" fill="#e8b84b" />
      <circle cx="77" cy="26" r="2.5" fill="#e8b84b" />
      <ellipse cx="80" cy="63" rx="3" ry="9" fill="#90b36e" transform="rotate(30 80 63)" />
      <ellipse cx="69" cy="48" rx="2.8" ry="8" fill="#86aa67" transform="rotate(-16 69 48)" />
      <path
        d="M24 82c4-2 7-2 11 0M85 82c4-2 7-2 11 0"
        stroke="#bca77f"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </>
  );
}

function FallowArt() {
  return (
    <>
      <circle cx="60" cy="47" r="35" fill="#f2ead7" />
      <ellipse cx="60" cy="84" rx="38" ry="8" fill="#d8c19b" />
      <path d="M26 82h68M32 76h57" stroke="#bca77f" strokeWidth="1.4" strokeLinecap="round" />
      <g stroke="#b89358" strokeWidth="2" strokeLinecap="round">
        <path d="M40 78c-2-5-1-8 2-12M47 79c0-5 1-8 3-11M68 78c2-5 3-7 6-10M76 79c1-4 2-7 5-9" />
      </g>
      <path d="M51 78c-4-7-3-13 1-18 4 5 5 11-1 18Z" fill="#9aad7d" />
      <path d="M66 79c-3-5-2-10 2-14 3 4 3 9-2 14Z" fill="#a7b887" />
      <circle cx="38" cy="86" r="2.3" fill="#ad926a" />
      <circle cx="82" cy="86" r="3" fill="#ad926a" />
      <circle cx="58" cy="88" r="1.8" fill="#ad926a" />
    </>
  );
}

function UndecidedArt() {
  return (
    <>
      <circle cx="60" cy="47" r="35" fill="#f2ead7" />
      <ellipse cx="60" cy="84" rx="38" ry="8" fill="#ded0b4" />
      <ellipse
        cx="60"
        cy="84"
        rx="28"
        ry="5.5"
        fill="none"
        stroke="#b6a37e"
        strokeWidth="1.3"
        strokeDasharray="4 4"
      />
      <path
        d="M60 79c-1-8 0-14 3-21"
        stroke="#6e8b5e"
        strokeWidth="2.2"
        strokeLinecap="round"
        fill="none"
      />
      <path d="M63 61c-4-1-6-4-6-8 5 0 8 3 6 8Z" fill="#8aa677" />
      <ellipse cx="60" cy="83" rx="4.2" ry="2.6" fill="#c7a36d" transform="rotate(-20 60 83)" />
      <circle cx="49" cy="70" r="1.8" fill="#c7a36d" />
      <circle cx="72" cy="72" r="1.8" fill="#c7a36d" />
      <circle cx="45" cy="60" r="1.5" fill="#c7a36d" />
    </>
  );
}

const art: Record<CropArt, () => JSX.Element> = {
  sesame: SesameArt,
  groundnut: GroundnutArt,
  "green-gram": GreenGramArt,
  "black-gram": BlackGramArt,
  chickpea: ChickpeaArt,
  "pigeon-pea": PigeonPeaArt,
  fallow: FallowArt,
  undecided: UndecidedArt,
};

export function CropIllustration({ crop, className = "", size = "md" }: CropIllustrationProps) {
  if (crop !== "fallow" && crop !== "undecided") {
    return (
      <Image
        src={cropPhotos[crop]}
        alt=""
        aria-hidden="true"
        width={816}
        height={816}
        sizes={artSizes[size]}
        className={`crop-art crop-photo crop-art--${size} ${className}`}
      />
    );
  }
  const Art = art[crop];
  return (
    <svg
      className={`crop-art crop-art--${size} ${className}`}
      viewBox="0 0 120 100"
      role="img"
      aria-hidden="true"
      focusable="false"
    >
      <Art />
    </svg>
  );
}

export function CropArtBadge({
  crop,
  size = "sm",
  label,
}: {
  crop: CropArt;
  size?: "xs" | "sm" | "md" | undefined;
  label?: string | undefined;
}) {
  return (
    <span
      className={`crop-art-badge crop-art-badge--${size}`}
      title={label}
      aria-hidden={label ? undefined : true}
    >
      <CropIllustration crop={crop} size={size} />
      {label && <span>{label}</span>}
    </span>
  );
}
