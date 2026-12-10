#!/usr/bin/env python3
"""Write the demo graph to a single-file Relate store: data/conference.rl.

    python data/make_store.py

The same file can then be queried from the relate CLI, served to an AI agent
over MCP, or opened from Python. See README.md, "Use the graph outside the app".
"""

from __future__ import annotations

import sys
import time
from pathlib import Path

import relate

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pipeline.loader import ROOT, load_file  # noqa: E402

GRAPH = ROOT / "app" / "public" / "data" / "graphlearn-2027.json"
STORE = ROOT / "data" / "conference.rl"


def main() -> None:
    if STORE.exists():
        STORE.unlink()
    t0 = time.time()
    with relate.connect(str(STORE)) as conn:
        counts = load_file(conn, GRAPH)
    print(f"wrote {STORE.relative_to(ROOT)}: {counts['nodes']} nodes, "
          f"{counts['relationships']} relationships in {time.time() - t0:.1f}s "
          f"({STORE.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
