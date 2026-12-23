"use client";

import NextLink from "next/link";
import {
  useParams as useNextParams,
  usePathname,
  useRouter,
  useSearchParams as useNextSearchParams,
} from "next/navigation";
import type { ComponentProps, ReactNode } from "react";

import { toHref, type NavigationInput } from "@/features/farming/lib/routes";

/**
 * The whole Nasa2 farming app is mounted under /farmer in SountKyi. Nasa2 code
 * uses root-relative paths ("/draw", "/results", "/agromind/prices", "/"), so
 * every navigation helper adds the prefix on the way out and strips it on the
 * way in. The prices page keeps its own /farmer/prices path.
 */
const FARMER_BASE = "/farmer";
const PRICES_FROM = "/agromind/prices";
const PRICES_TO = "/farmer/prices";

export function withFarmerBase(to: string): string {
  if (!to.startsWith("/")) return to;
  if (to === PRICES_FROM || to.startsWith(`${PRICES_FROM}?`) || to.startsWith(`${PRICES_FROM}#`)) {
    return `${PRICES_TO}${to.slice(PRICES_FROM.length)}`;
  }
  if (to === "/") return FARMER_BASE;
  if (to === FARMER_BASE || to.startsWith(`${FARMER_BASE}/`) || to.startsWith(`${FARMER_BASE}?`) || to.startsWith(`${FARMER_BASE}#`)) {
    return to;
  }
  return `${FARMER_BASE}${to}`;
}

export function stripFarmerBase(pathname: string): string {
  if (pathname === FARMER_BASE) return "/";
  if (pathname === PRICES_TO || pathname.startsWith(`${PRICES_TO}/`)) {
    return `${PRICES_FROM}${pathname.slice(PRICES_TO.length)}`;
  }
  if (pathname.startsWith(`${FARMER_BASE}/`)) return pathname.slice(FARMER_BASE.length);
  return pathname;
}

type LinkProps = Omit<ComponentProps<typeof NextLink>, "href"> & {
  to: string;
  children?: ReactNode;
};

export function Link({ to, ...props }: LinkProps) {
  return <NextLink href={withFarmerBase(to)} {...props} />;
}

export function useNavigate() {
  const router = useRouter();
  return (input: NavigationInput) => {
    router.push(withFarmerBase(toHref(input)));
  };
}

/**
 * Navigation chrome only needs the pathname. Calling useSearchParams() here
 * would force an App Router CSR bailout for the entire route whenever it is
 * used outside a Suspense boundary (e.g. TopBar / SiteNavigation), so keep
 * this hook strictly pathname-only. The /farmer prefix is stripped so Nasa2
 * page code keeps comparing root-relative paths ("/draw", "/", ...).
 */
export function useLocation() {
  const pathname = usePathname();
  return { pathname: stripFarmerBase(pathname) };
}

export function useSearchParams() {
  const searchParams = useNextSearchParams();
  return [new URLSearchParams(searchParams.toString())] as const;
}

export function useParams(): Record<string, string | undefined> {
  const params = useNextParams() as Record<string, string | string[] | undefined>;
  return Object.fromEntries(
    Object.entries(params).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value]),
  );
}
