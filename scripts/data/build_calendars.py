"""Publish the model's regional growing periods without duplicating coefficients."""
import json
from pathlib import Path

from national_params import REGIONS


def main():
    output = Path(__file__).resolve().parents[2] / "apps/web/lib/data/calendars.json"
    calendars = {key: entry["calendar"] for key, entry in REGIONS.items()}
    output.write_text(json.dumps(calendars, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
