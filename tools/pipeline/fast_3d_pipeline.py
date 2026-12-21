#!/usr/bin/env python3
"""
Fast-Anything Batch 3D Asset Verification & Manifest Accelerator.

Uses Rust-backed `fast_anything` bindings when installed on the RTX 4070 Ti
workstation, and falls back cleanly to Python `ProcessPoolExecutor` so asset
budget verification (< 5 MB per GLB, SHA-256 digests) works everywhere.

Usage:
  python3 tools/pipeline/fast_3d_pipeline.py --scan assets/studio
"""

from __future__ import annotations

import argparse
import concurrent.futures
import hashlib
import json
import time
from pathlib import Path
from typing import Any

MAX_GLB_BYTES = 5 * 1024 * 1024

try:
    import fast_anything  # type: ignore  # Optional local Rust acceleration bindings

    HAS_FAST_ANYTHING = True
except ImportError:
    fast_anything = None
    HAS_FAST_ANYTHING = False


def inspect_glb(file_path_str: str) -> dict[str, Any]:
    path = Path(file_path_str)
    data = path.read_bytes()
    size = len(data)
    digest = hashlib.sha256(data).hexdigest()
    is_glb = data[:4] == b"glTF"
    return {
        "file": str(path),
        "bytes": size,
        "under_5mb": size < MAX_GLB_BYTES,
        "valid_glb_header": is_glb,
        "sha256": digest,
    }


def scan_directory(root: Path) -> dict[str, Any]:
    started = time.perf_counter()
    glbs = sorted(str(p) for p in root.rglob("*.glb"))

    if HAS_FAST_ANYTHING and hasattr(fast_anything, "parallel_map"):
        results = list(fast_anything.parallel_map(inspect_glb, glbs))
        engine = "fast_anything_rust"
    else:
        with concurrent.futures.ProcessPoolExecutor() as pool:
            results = list(pool.map(inspect_glb, glbs))
        engine = "python_process_pool"

    failures = [r for r in results if not r["under_5mb"] or not r["valid_glb_header"]]
    return {
        "ok": len(failures) == 0,
        "engine": engine,
        "scanned_count": len(results),
        "failures": len(failures),
        "elapsed_ms": round((time.perf_counter() - started) * 1000, 2),
        "assets": results,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Fast-Anything 3D Studio Asset Gate")
    parser.add_argument("--scan", default="assets/studio", help="Directory containing .glb assets")
    args = parser.parse_args()

    summary = scan_directory(Path(args.scan))
    print(json.dumps(summary, indent=2))
    return 0 if summary["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
