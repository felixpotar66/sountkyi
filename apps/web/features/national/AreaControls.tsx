"use client";

import { useState } from "react";
import { Globe2, MapPin, RotateCcw, Search } from "lucide-react";
import type { NationalPredictions } from "@/lib/data/types";
import { useScope } from "./Scope";

export function AreaControls({ predictions, search = false }: { predictions: NationalPredictions; search?: boolean }) {
  const { area, district, choose } = useScope();
  const [query, setQuery] = useState("");
  const selectDistrict = (id: string) => {
    const row = predictions.districts.find((item) => item.id === id);
    if (row) choose(row.region_id, row.id);
  };
  return (
    <div className="national-area-controls">
      {search && (
        <label className="national-area-search">
          <Search size={14} aria-hidden />
          <input list="national-district-search" value={query} placeholder="Search any district…" aria-label="Search any district" onChange={(event) => {
            setQuery(event.target.value);
            const row = predictions.districts.find((item) => item.name.toLowerCase() === event.target.value.toLowerCase());
            if (row) { selectDistrict(row.id); setQuery(""); }
          }} />
          <datalist id="national-district-search">{predictions.districts.map((row) => <option key={row.id} value={row.name}>{predictions.regions.find((r) => r.id === row.region_id)?.name}</option>)}</datalist>
        </label>
      )}
      <label className="national-area-select"><Globe2 size={13} aria-hidden /><span className="sr-only">State or region</span>
        <select aria-label="State or region" value={area} onChange={(event) => choose(event.target.value)}>
          <option value="">All Myanmar</option>
          {predictions.regions.map((region) => <option key={region.id} value={region.id}>{region.name}</option>)}
        </select>
      </label>
      <label className="national-area-select"><MapPin size={13} aria-hidden /><span className="sr-only">District</span>
        <select aria-label="District" value={district} onChange={(event) => selectDistrict(event.target.value)}>
          <option value="">All districts</option>
          {predictions.districts.filter((row) => !area || row.region_id === area).map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
        </select>
      </label>
      {(area || district) && <button type="button" className="national-icon-button" aria-label="Reset to all Myanmar" title="Reset to all Myanmar" onClick={() => choose("")}><RotateCcw size={14} /></button>}
    </div>
  );
}
