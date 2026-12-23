import { useCallback, useEffect, useRef, useState } from "react";
import { getNasaClimate, nasaGridCell } from "./nasa";
import type { FieldFarm, NasaClimate } from "../types";

const initialState: NasaClimate = {
  monthly: null,
  imerg: null,
  status: "loading",
  source: "none",
};

export function useNasaClimate(farm: FieldFarm | undefined): {
  climate: NasaClimate;
  refreshing: boolean;
  refresh: () => void;
} {
  const [climate, setClimate] = useState<NasaClimate>(initialState);
  const [refreshing, setRefreshing] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  const requestId = useRef(0);
  const forceNext = useRef(false);
  const loadedKey = useRef<string | null>(null);

  const cellKey = farm ? nasaGridCell(farm.centroid).key : null;
  const farmId = farm?.id;
  const isDemo = Boolean(farm?.isDemo);
  const lat = farm?.centroid.lat;
  const lon = farm?.centroid.lon;
  const loadKey = farmId && cellKey ? `${farmId}:${cellKey}` : null;

  useEffect(() => {
    if (!farmId || !cellKey || lat === undefined || lon === undefined) {
      setClimate({ ...initialState, status: "unavailable" });
      setRefreshing(false);
      return;
    }

    let cancelled = false;
    const currentRequest = requestId.current + 1;
    requestId.current = currentRequest;
    const force = forceNext.current;
    forceNext.current = false;
    if (loadedKey.current !== loadKey) {
      setClimate(initialState);
      loadedKey.current = loadKey;
    }
    setRefreshing(true);

    getNasaClimate(
      { lat, lon },
      {
        isDemo,
        forceRefresh: force,
      },
    )
      .then((result) => {
        if (cancelled || currentRequest !== requestId.current) return;
        setClimate(result);
      })
      .catch(() => {
        if (cancelled || currentRequest !== requestId.current) return;
        setClimate({
          monthly: null,
          imerg: null,
          status: "unavailable",
          source: "none",
          errorCode: "network",
        });
      })
      .finally(() => {
        if (cancelled || currentRequest !== requestId.current) return;
        setRefreshing(false);
      });

    return () => {
      cancelled = true;
    };
  }, [cellKey, farmId, isDemo, lat, lon, loadKey, reloadToken]);

  const refresh = useCallback(() => {
    forceNext.current = true;
    setReloadToken((token) => token + 1);
  }, []);

  return { climate, refreshing, refresh };
}
