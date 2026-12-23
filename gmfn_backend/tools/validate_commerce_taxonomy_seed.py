from __future__ import annotations

import argparse
import json
from pathlib import Path

from app.services.commerce_taxonomy_seed_service import load_seed_package, seed_package_counts


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate the review-only governed commerce taxonomy seed package.")
    parser.add_argument("package", type=Path)
    args = parser.parse_args()
    package = load_seed_package(args.package)
    print(json.dumps({"status": "valid_review_required_package", "counts": seed_package_counts(package)}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
