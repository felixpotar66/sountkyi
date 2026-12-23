import type { Metadata } from "next";

export function processHead(title: string, description: string): Metadata {
  const fullTitle = `${title} — SountKyi`;
  return {
    title: fullTitle,
    description,
    openGraph: {
      title: fullTitle,
      description,
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
    },
  };
}
