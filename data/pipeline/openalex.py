"""Small, cached OpenAlex client.

Every response is cached on disk (data/.cache/openalex), so a rebuild after the
first run makes no network calls and costs nothing. If OPENALEX_API_KEY is set,
it is sent as a Bearer header; without it, the no-key daily budget applies.
"""

from __future__ import annotations

import hashlib
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

BASE = "https://api.openalex.org"
CACHE_DIR = Path(__file__).resolve().parent.parent / ".cache" / "openalex"
USER_AGENT = "FairReviewer/1.0 (+https://github.com/nirvikpatel/Fair-Reviewer)"


class BudgetExhausted(RuntimeError):
    """OpenAlex refused the call because today's usage budget is spent."""


class OpenAlex:
    def __init__(self, api_key: str | None = None, verbose: bool = True) -> None:
        self.api_key = api_key if api_key is not None else os.environ.get("OPENALEX_API_KEY") or None
        self.verbose = verbose
        self.calls = 0
        self.cache_hits = 0
        self.cost_usd = 0.0
        CACHE_DIR.mkdir(parents=True, exist_ok=True)

    def get(self, path: str, params: dict[str, str | int]) -> dict:
        query = urllib.parse.urlencode(sorted((k, str(v)) for k, v in params.items()))
        url = f"{BASE}{path}?{query}"
        key = hashlib.sha256(url.encode()).hexdigest()[:24]
        cache_file = CACHE_DIR / f"{key}.json"
        if cache_file.exists():
            self.cache_hits += 1
            return json.loads(cache_file.read_text())

        headers = {"User-Agent": USER_AGENT, "Accept": "application/json"}
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"

        for attempt in range(6):
            req = urllib.request.Request(url, headers=headers)
            try:
                with urllib.request.urlopen(req, timeout=60) as resp:
                    body = json.loads(resp.read().decode())
                break
            except urllib.error.HTTPError as err:
                detail = err.read().decode(errors="replace")[:400]
                if err.code == 429 and "budget" in detail.lower():
                    raise BudgetExhausted(
                        "OpenAlex daily budget is spent. Set OPENALEX_API_KEY (free key, $1/day) "
                        "or rerun tomorrow; cached responses are kept."
                    ) from err
                if err.code in (429, 500, 502, 503, 504) and attempt < 5:
                    time.sleep(2**attempt)
                    continue
                raise RuntimeError(f"OpenAlex {err.code} for {url}: {detail}") from err
            except urllib.error.URLError:
                if attempt < 5:
                    time.sleep(2**attempt)
                    continue
                raise
        self.calls += 1
        self.cost_usd += float((body.get("meta") or {}).get("cost_usd") or 0)
        cache_file.write_text(json.dumps(body))
        if self.verbose and self.calls % 20 == 0:
            print(f"  openalex: {self.calls} calls, ${self.cost_usd:.4f} so far")
        time.sleep(0.12)  # stay well under the per-second limit
        return body

    def works(self, filters: str, select: str, per_page: int = 100, sort: str | None = None,
              max_pages: int = 1) -> list[dict]:
        # Basic page= paging: cursor paging needs an API key, and we never need
        # more than a few pages.
        results: list[dict] = []
        for page in range(1, max_pages + 1):
            params: dict[str, str | int] = {
                "filter": filters,
                "select": select,
                "per_page": per_page,
                "page": page,
            }
            if sort:
                params["sort"] = sort
            body = self.get("/works", params)
            batch = body.get("results", [])
            results.extend(batch)
            if len(batch) < per_page:
                break
        return results

    def group_by(self, path: str, filters: str, field: str) -> list[dict]:
        body = self.get(path, {"filter": filters, "group_by": field, "per_page": 200})
        return body.get("group_by", [])

    def authors_by_ids(self, ids: list[str], select: str) -> list[dict]:
        out: list[dict] = []
        for i in range(0, len(ids), 50):
            chunk = ids[i : i + 50]
            body = self.get(
                "/authors",
                {"filter": "openalex:" + "|".join(chunk), "select": select, "per_page": 100},
            )
            out.extend(body.get("results", []))
        return out


def short_id(openalex_url: str | None) -> str | None:
    if not openalex_url:
        return None
    return openalex_url.rstrip("/").split("/")[-1]


def abstract_from_index(inverted: dict | None) -> str:
    if not inverted:
        return ""
    positions: list[tuple[int, str]] = []
    for word, idxs in inverted.items():
        for i in idxs:
            positions.append((i, word))
    positions.sort()
    return " ".join(w for _, w in positions)
