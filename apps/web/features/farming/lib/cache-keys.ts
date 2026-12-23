/**
 * Single source of truth for browser cache keys derived from the farm
 * storage family. `fieldshift-magway.v1` itself stays in lib/storage.ts
 * (STORAGE_KEY) so this module only covers derived caches.
 */
export const NASA_CLIMATE_CACHE_KEY = "fieldshift-magway.nasa.v1";
export const SOIL_CACHE_KEY = "fieldshift-magway.soil.v1";
