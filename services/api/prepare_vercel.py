"""Bundle monorepo dependencies into `services/api` for the Vercel FastAPI build.

Vercel's Python bundler only includes files under the service `root` and excludes
`**/public/**`, while this service imports `ml.earthnet` and reads three JSON
artifacts from `apps/web/public/data`. This script runs as the service's
`buildCommand` (with `cwd` = `services/api`) before the function bundle is packed.
"""
from __future__ import annotations

import shutil
from pathlib import Path

API_DIR = Path(__file__).resolve().parent
REPO_ROOT = API_DIR.parents[1]
PUBLIC_DATA = REPO_ROOT / "apps" / "web" / "public" / "data"
ML_SOURCE = REPO_ROOT / "ml" / "earthnet.py"


def main() -> None:
    if not ML_SOURCE.is_file():
        raise SystemExit(f"Cannot find {ML_SOURCE}")

    ml_pkg = API_DIR / "ml"
    ml_pkg.mkdir(parents=True, exist_ok=True)
    (ml_pkg / "__init__.py").write_text("", encoding="utf-8")
    shutil.copy2(ML_SOURCE, ml_pkg / "earthnet.py")

    data_target = API_DIR / "app" / "_data"
    data_target.mkdir(parents=True, exist_ok=True)
    for name in ("models.json", "earthnet.json", "investigations.json"):
        shutil.copy2(PUBLIC_DATA / name, data_target / name)

    print(f"[sountkyi-api] Bundled earthnet.py and 3 data artifacts into {API_DIR}")


if __name__ == "__main__":
    main()
