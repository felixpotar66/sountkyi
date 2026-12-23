# SountKyi nationwide design and rollout

**Option A · Implementation and verification**

The local production build includes both workspaces. The design below is the release checklist. The following notes describe the current data and test coverage.

- The app resolves all 74 bundled district polygons. Nay Pyi Taw is independently selectable in the atlas and district list. Its two district forecasts use the Mandalay regional model for regional comparisons, calendars and market references.
- Opening a location requests a 16-day Open-Meteo forecast. The service reuses recent provider responses for up to 15 minutes. The last complete values are available offline. The regional month-one blend updates within its forecast cycle. The complete national hazard, yield and crop condition records keep their published dates until the next model build.
- The field planner uses six detailed rotation calendars. The comparison tool also includes paddy and maize. The regional growing periods come from the national model coefficients. Precise rotation windows still use the FAO Central Dry Zone reference. District coverage does not establish local agronomic validation.
- Both AI routes use the same DeepSeek settings. The Advisor receives the selected rotation, season and district. Field outlines stay in the farmer workspace. The server uses the field centroid for NASA queries. Chat messages and submitted images go to the AI provider.
- Run `pnpm test` for the data, ranking, geographic and service checks. Against a local production server, run `python scripts/qa_nationwide.py --port 3100` with Python Playwright and Chromium installed. The browser check uses an isolated profile, a fixed place-search result and bundled forecast responses to exercise both modes without contacting the AI provider.

Both interfaces use the same public forecasts, market records and methods. A professional can compare places across Myanmar. A farmer can apply the same evidence to a field. A switch starts a new visit to the destination homepage. It never changes a saved farm or opens it for someone using Professional mode.

## What a farmer sees

1. **Choose a region.** Open Farmer mode at `/farmer`. The first screen shows all of Myanmar in 3D with no selection. Tap a state, region or Nay Pyi Taw. A searchable English and Burmese list offers the same choices. A 2D map works on devices without WebGL. **Saved farms** stays accessible from this screen.
2. **Mark your field.** The map zooms to the selected area and opens a detailed drawing map. Search for a town or village, pan to the field, then tap around its edges. Show the area in acres, **Undo**, **Change region** and **Confirm field**. Start the location refresh in the background so it never blocks drawing.
3. **Confirm the place.** Show the district and region derived from the boundary. If it crosses districts, show the overlap and ask which district to use for the outlook. If the boundary falls outside the chosen region, offer the detected region or let the farmer edit the outline. Never silently substitute the nearest district.
4. **Describe the farm.** Collect crop history, season, water access, soil and priorities. Reuse saved answers when editing a field.
5. **Review the plan.** Lead with the recommended action and its timing. Show what influenced it, including local crop calendars, water constraints and relevant hazards. Keep all six hazards and pest risk accessible. Put source, date, units and method under **Why this plan?** Keep the district outlook available even for crops without a rotation model.

**Proposed interaction** — selecting a region goes straight to field marking. Climate layers remain available as an optional view. Returning farmers can open a saved field in one tap from the map homepage.

## What a professional sees

Professional mode opens at `/overview` with the national picture. Selecting a location opens its risks, weather, crop condition, yield outlook and market context. Analysts can compare districts, inspect the inputs and preview the public explanation a farmer would see. A preview uses public information or an explicitly entered scenario. It never reads a saved farm.

| Switch | Destination | Preserved |
| --- | --- | --- |
| Professional → Farmer | Whole Myanmar 3D map | Language, theme, display scale and saved work |
| Farmer → Professional | National overview | The same preferences and saved work |

Do not carry over a selected place, map zoom, crop, chat or open report. Keep saved work in its own workspace. Selecting a place within either mode still retrieves the same public evidence.

## How information stays consistent

**One location record.** Map atlas codes, district polygons, prediction IDs and market regions to a common set of places. The current files have 14 regional entries and 74 district entries. Det Khi Na and Oke Ta Ra are grouped under Mandalay in the prediction file. Reconcile the boundaries and identifiers for Nay Pyi Taw before release. Check actual polygon coverage, including islands and border areas, in addition to matching IDs.

**One interpretation of each measure.** Match location, period, unit, source and model version before comparing values. Separate climate averages, observed weather and future rainfall. Distinguish district estimates from field measurements and retail prices from wholesale quotes. Keep the original dates of satellite scenes. A missing price or rainfall value must never become zero.

**One planning method.** Apply local growing calendars, crop rotation and water constraints first. Use relevant forecasts and market evidence to compare eligible options. Explain which inputs changed the ranking. Keep a saved plan intact when new data arrives and offer a comparison before replacing it.

**One DeepSeek integration.** Both assistants already use `deepseek-flash`. Consolidate their server-side calls, data tools and recommendation logic. The Professional Analyst explains regional patterns. The Farmer Advisor uses the selected field only in the farmer session. Both cite the same dated records for the same question. Keep numeric calculations in the models and planning engine.

**Direct language.** Lead with the finding and action. Remove generic demo, uncertainty and professional-review boilerplate in both languages. Keep brief facts that affect decisions, such as the forecast period or the date of a saved outlook. Preserve urgent safety instructions. Never turn a scenario into an observed event.

## Refresh on opening a location

| Situation | Experience |
| --- | --- |
| Online, first visit | Load the bundled outlook if available. Check for updated inputs and calculate the location’s latest results. |
| Online, returning visit | Show the saved outlook immediately. Check for changes, combine duplicate requests and replace the record only after validation. |
| Offline or refresh fails | Keep the last complete outlook and its original date. If its forecast window has passed, show it as a past outlook. |
| Offline, no saved record | Use available bundled data and show which items need a connection. Never use another district’s figures. |

Opening a region refreshes that region. Confirming or reopening a field refreshes its district. Both modes use the same persistent public cache on the device. A change to an input triggers recalculation of dependent scores. National comparisons show the date of their last complete snapshot. Opening one district does not redate the national map.

Cache the application shell, national map, boundary data and opened outlooks for offline reopening. Test this after closing the browser. Detailed imagery depends on available map tiles and permitted storage. DeepSeek and new data downloads require connectivity. No scheduled nationwide polling is needed.

## Delivery sequence and release checks

Every stage covers Myanmar nationwide. No region gets a separate pilot release.

| Stage | Work | Ready for review when |
| --- | --- | --- |
| 1. Geography and navigation | Reuse the 3D atlas as Farmer home. Remove Magway-only routing, default map center and eligibility checks. Reconcile nationwide boundaries. | Every choice opens the correct drawing extent. Both mode switches return home. Existing farms still open. |
| 2. Shared outlooks | Connect both views to dated, versioned location records. Add on-open refresh and offline storage. | The same district and period produce matching values in both modes after refresh, restart and a failed download. |
| 3. Nationwide planning | Map local crop calendars and regional inputs. Connect the planner, prices, district evidence and professional preview. | Every supported zone has reviewed calendar inputs. Tests cover rainfed and irrigated fields, missing prices, unsupported crops and district borders. |
| 4. Shared AI and language | Consolidate DeepSeek calls and explanation tools. Review English and Burmese copy. | Both assistants agree with the displayed figures. The Farmer Advisor reproduces the planner’s ranking given the same inputs. Professional requests contain no saved field data. |
| 5. Release verification | Check every mapped area automatically and test representative coastal, delta, upland, dry-zone, island and urban-edge fields on mobile and desktop. | Both languages, keyboard navigation, 2D fallback, offline reopening and interrupted updates pass. Record any geographic gaps before release. |

**Scope boundary** — Farm aggregation, agency messaging and central collection of personal records stay outside Option A. Nationwide observations use new GIBS imagery. The original Sentinel research assets remain available to the data pipeline for reproducibility.

## Regional observations

Professional pages share one selection for the life of the workspace. A region is the union of its mapped districts. The capital is separated from Mandalay for observations and district summaries. The regional rainfall scenario uses the parent model grid. The national model aggregates its regional runs. Independent district runs can produce different totals.

Run these data jobs from the project root. The satellite job uses Pillow and NumPy. Both DMH PDF jobs use pdfplumber. Keep the dated source and table validation together when advancing to another release. Check the new PDF visually before refreshing the packaged readings. The server refreshes public bulletin listings separately every 30 minutes on demand.

- `python scripts/data/build_satellite.py` generates district masks, 36 monthly cropland NDVI summaries, reference scenes and paired flood statistics using NASA GIBS WMS data. The 0.01° grid spans 92–102° E and 9–29° N. Dates follow the model anchor. Custom dates use the same grid through the VIIRS endpoint.
- `python scripts/data/build_agromet.py` reads the [DMH agricultural weather bulletin](https://www.moezala.gov.mm/en/bulletin/136005). Keep subregional rows separate. Trace rainfall is unquantified. The application computes rainfall less reported evapotranspiration only for numeric observations.
- `python scripts/data/build_rivers.py` reads the [DMH river forecast archive](https://www.moezala.gov.mm/en/forecast/136004). Measurements use local gauge datums. Compare change within a station. Never interpolate to unsampled regions.
- `node --experimental-strip-types scripts/data/build_announcements.mjs` snapshots DMH and Ministry of Information listings for disconnected use. Region mentions are a text filter. They establish neither affected boundaries nor active alert status.

Flood comparisons exclude gray insufficient-data cells. The transparent background indicates no detected water and can include missing imagery. Newly detected water can include ordinary surface water. The exposed area intersects these cells with the MODIS IGBP croplands class, excluding mosaics. The NDVI comparison uses midpoint values of the NASA palette for cells visible on both dates. A monthly history point uses all visible crop cells in that month. Reported areas use the spherical area at each row's latitude. A smaller selection clips only the satellite comparison. The government records and forecast retain their original geographic scopes.
