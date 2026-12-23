export const PUBLIC_ROUTES = [
  "/",
  "/explore",
  "/draw",
  "/setup",
  "/results",
  "/plan",
  "/farms",
  "/advisor",
  "/agromind/prices",
  "/rotation/baseline",
  "/rotation/custom",
  "/story/baseline",
  "/story/custom",
] as const;

export const RETIRED_AGROMIND_REDIRECTS = [
  "/agromind/setup",
  "/agromind/rotation",
  "/agromind/environment",
  "/agromind/advisor",
] as const;

export type NavigationSearch = Record<string, string | number | boolean | undefined>;

export interface NavigationDestination {
  to: string;
  params?: Record<string, string | undefined>;
  search?: NavigationSearch;
}

export type NavigationInput = string | NavigationDestination;

export function toHref(input: NavigationInput): string {
  if (typeof input === "string") return input;

  let path = input.to;
  for (const [key, value] of Object.entries(input.params ?? {})) {
    if (value != null) {
      path = path.replaceAll(`$${key}`, encodeURIComponent(value));
    }
  }

  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(input.search ?? {})) {
    if (value != null) search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `${path}?${query}` : path;
}
