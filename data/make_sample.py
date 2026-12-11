"""Build the sample files for "Your data" (app/public/samples/*.csv).

A small committee in a different field from the demo, so the sample shows the
own-data path on fresh records:

  papers.csv     8 real 2025 papers in OpenAlex topic T10203 (Recommender Systems),
                 used as stand-in submissions, with their real authors
  reviewers.csv  14 real, active researchers in the same topic, with about half of
                 their recent co-authors among the paper authors listed as declared
  pairs.csv      a current assignment made by plain topic matching (word overlap)
                 plus declared conflicts, the usual way. It is made up for the sample.

People are identified by ORCID iD when OpenAlex has one, otherwise by OpenAlex id,
so the sample exercises both formats. No bids or scores: the sample has no ring,
because real people must never appear in one.

Usage: python data/make_sample.py   (about 20 OpenAlex requests, cached in data/.cache)
"""

from __future__ import annotations

import csv
import random
import re
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from pipeline.openalex import OpenAlex, abstract_from_index, short_id  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "app" / "public" / "samples"
TOPIC = "T10203"
YEAR = 2026
N_PAPERS = 8
N_REVIEWERS = 24
MAX_WORKS = 800  # very large profiles are often several people merged by name
SEED = 7

STOP = set("a an and are as at be by for from in into is it of on or that the this to with we our via using based new".split())


def words(text: str) -> set[str]:
    return {w for w in re.findall(r"[a-z][a-z0-9-]{2,}", text.lower()) if w not in STOP}


def person_id(author: dict) -> str:
    orcid = (author.get("orcid") or "").replace("https://orcid.org/", "")
    return orcid or short_id(author.get("id")) or ""


def main() -> None:
    rng = random.Random(SEED)
    oa = OpenAlex()

    works = oa.works(
        f"primary_topic.id:{TOPIC},publication_year:2025,type:article",
        "id,display_name,publication_year,authorships,abstract_inverted_index,cited_by_count",
        sort="cited_by_count:desc",
        max_pages=1,
    )
    papers = []
    for w in works:
        auths = w.get("authorships") or []
        abstract = abstract_from_index(w.get("abstract_inverted_index"))
        title = re.sub(r"<[^>]+>", "", w.get("display_name") or "").strip()
        if not (3 <= len(auths) <= 6) or len(abstract) < 300 or re.search(r"\b(survey|review)\b", title, re.I):
            continue
        papers.append({"work": w, "title": title, "abstract": abstract[:1200]})
        if len(papers) == N_PAPERS:
            break

    author_info: dict[str, dict] = {}
    paper_authors: dict[int, list[str]] = {}
    for i, p in enumerate(papers):
        ids = []
        for a in p["work"]["authorships"]:
            au = a.get("author") or {}
            oid = short_id(au.get("id"))
            if oid:
                author_info[oid] = au
                ids.append(oid)
        paper_authors[i] = ids
    all_authors = {a for ids in paper_authors.values() for a in ids}

    groups = oa.group_by("/works", f"primary_topic.id:{TOPIC},publication_year:2023-2025", "authorships.author.id")
    pool = [short_id(g["key"]) for g in groups if g.get("key")][:180]
    pool_info = {short_id(a["id"]): a for a in oa.authors_by_ids(pool, "id,display_name,orcid,works_count")}
    # ORCID-linked, mid-size profiles: the most reliable OpenAlex records.
    eligible = [
        a for a in pool
        if a in pool_info and pool_info[a].get("orcid") and 20 <= (pool_info[a].get("works_count") or 0) <= MAX_WORKS and a not in all_authors
    ]
    reviewers = eligible[:8] + rng.sample(eligible[8:], min(N_REVIEWERS - 9, len(eligible[8:])))
    # One paper author also sits on the committee, as happens at real conferences.
    reviewers.append(paper_authors[0][0])
    pool_info.setdefault(paper_authors[0][0], author_info[paper_authors[0][0]])

    # Who wrote with whom recently, to fill in realistic declarations.
    profile: dict[str, set[str]] = {}
    coauthors: dict[str, set[str]] = defaultdict(set)
    for r in reviewers:
        rows = oa.works(f"authorships.author.id:{r},publication_year:{YEAR - 4}-{YEAR}", "id,display_name,authorships", per_page=100)
        profile[r] = set().union(*[words(x.get("display_name") or "") for x in rows]) if rows else set()
        for x in rows:
            for a in x.get("authorships") or []:
                oid = short_id((a.get("author") or {}).get("id"))
                if oid and oid != r:
                    coauthors[r].add(oid)

    declared: dict[str, list[str]] = {}
    for r in reviewers:
        mine = sorted(coauthors[r] & all_authors)
        declared[r] = [a for a in mine if rng.random() < 0.5]

    # Current assignment: word-overlap topic matching plus declared conflicts only.
    load: dict[str, int] = defaultdict(int)
    candidates = []
    for i, p in enumerate(papers):
        pw = words(p["title"] + " " + p["abstract"])
        for r in reviewers:
            if r in paper_authors[i] or any(a in declared[r] for a in paper_authors[i]):
                continue
            overlap = len(pw & profile[r]) / (len(pw | profile[r]) or 1)
            candidates.append((overlap, r, i))
    candidates.sort(reverse=True)
    assigned: dict[int, list[str]] = defaultdict(list)
    for _, r, i in candidates:
        if len(assigned[i]) < 3 and load[r] < 3:
            assigned[i].append(r)
            load[r] += 1

    # Every fourth reviewer is listed by OpenAlex id, so the sample uses both id formats.
    by_openalex = set(reviewers[3::4])

    def pid(oid: str) -> str:
        if oid in by_openalex:
            return oid
        return person_id(pool_info.get(oid) or author_info.get(oid) or {"id": oid})

    OUT.mkdir(parents=True, exist_ok=True)
    with open(OUT / "papers.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["paper_id", "title", "abstract", "author_ids"])
        for i, p in enumerate(papers):
            w.writerow([f"REC-{101 + i}", p["title"], p["abstract"], ";".join(pid(a) for a in paper_authors[i])])
    with open(OUT / "reviewers.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["reviewer_id", "name", "declared_conflicts"])
        for r in reviewers:
            info = pool_info.get(r) or author_info.get(r) or {}
            w.writerow([pid(r), info.get("display_name") or "", ";".join(pid(a) for a in declared[r])])
    with open(OUT / "pairs.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["reviewer_id", "paper_id", "assigned"])
        for i in range(len(papers)):
            for r in assigned[i]:
                w.writerow([pid(r), f"REC-{101 + i}", "yes"])

    n_orcid = sum(1 for oid in set(reviewers) | all_authors if "-" in pid(oid))
    print(f"papers {len(papers)}, reviewers {len(reviewers)}, people {len(set(reviewers) | all_authors)} ({n_orcid} with ORCID)")
    print(f"declared conflicts {sum(len(v) for v in declared.values())}, assigned slots {sum(len(v) for v in assigned.values())}")
    print(f"openalex calls {oa.calls}, cache hits {oa.cache_hits}, ${oa.cost_usd:.4f}")


if __name__ == "__main__":
    main()
