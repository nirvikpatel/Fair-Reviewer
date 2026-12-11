"""Text embeddings for topic matching.

Uses Cloudflare Workers AI (@cf/baai/bge-small-en-v1.5, 384 dimensions), the same
model the live app's /api/embed endpoint uses, so vectors built here and vectors
built in the browser are comparable. Needs CLOUDFLARE_ACCOUNT_ID and
CLOUDFLARE_API_TOKEN. Results are cached in data/.cache/embeddings.
"""

from __future__ import annotations

import hashlib
import json
import math
import os
import urllib.request
from pathlib import Path

MODEL = "@cf/baai/bge-small-en-v1.5"
DIM = 384
CACHE_DIR = Path(__file__).resolve().parent.parent / ".cache" / "embeddings"


def _normalize(v: list[float]) -> list[float]:
    n = math.sqrt(sum(x * x for x in v)) or 1.0
    return [x / n for x in v]


def embed(texts: list[str]) -> list[list[float]]:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    out: list[list[float] | None] = [None] * len(texts)
    missing: list[int] = []
    for i, t in enumerate(texts):
        f = CACHE_DIR / (hashlib.sha256((MODEL + "\n" + t).encode()).hexdigest()[:32] + ".json")
        if f.exists():
            out[i] = json.loads(f.read_text())
        else:
            missing.append(i)

    if missing:
        account = os.environ.get("CLOUDFLARE_ACCOUNT_ID")
        token = os.environ.get("CLOUDFLARE_API_TOKEN")
        if not account or not token:
            raise RuntimeError(
                "Embeddings need CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN "
                "(Workers AI). Cached vectors are used when present."
            )
        url = f"https://api.cloudflare.com/client/v4/accounts/{account}/ai/run/{MODEL}"
        for start in range(0, len(missing), 50):
            batch = missing[start : start + 50]
            payload = json.dumps({"text": [texts[i][:2000] for i in batch]}).encode()
            req = urllib.request.Request(
                url,
                data=payload,
                headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=120) as resp:
                body = json.loads(resp.read().decode())
            if not body.get("success"):
                raise RuntimeError(f"Workers AI embedding failed: {body.get('errors')}")
            vectors = body["result"]["data"]
            for i, v in zip(batch, vectors):
                v = _normalize(v)
                out[i] = v
                f = CACHE_DIR / (hashlib.sha256((MODEL + "\n" + texts[i]).encode()).hexdigest()[:32] + ".json")
                f.write_text(json.dumps(v))
    return [v if v is not None else [] for v in out]


def cosine(a: list[float], b: list[float]) -> float:
    return sum(x * y for x, y in zip(a, b))
