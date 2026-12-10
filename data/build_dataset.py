#!/usr/bin/env python3
"""Build the Fair Reviewer demo graph.

Real part (OpenAlex, CC0): recent papers in the OpenAlex topic "Advanced Graph
Neural Networks" (T11273) stand in as submissions to a fictional conference,
GraphLearn 2027. The program committee is drawn from the most active authors in
the same topic. For every one of these people we fetch their 2019-2026
publications, and from those we derive co-authorship, affiliations and expertise.

Synthetic part (labelled `synthetic: true`): reviewer bids, a first-round review
assignment made by plain topic matching, review scores, partial "declared
conflict" lists, and a planted collusion ring of fictional people.

Output:
  app/public/data/graphlearn-2027.json  the graph the browser app loads
  data/manifest.json                    counts, sources, settings

Then run data/make_store.py to write the single-file store data/conference.rl.

Usage:
  python data/build_dataset.py            # uses cached responses when present
  OPENALEX_API_KEY=... python data/build_dataset.py
"""

from __future__ import annotations

import json
import random
import re
import sys
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from pipeline import synthetic  # noqa: E402
from pipeline.embeddings import DIM, MODEL as EMBED_MODEL, cosine, embed  # noqa: E402
from pipeline.openalex import BudgetExhausted, OpenAlex, abstract_from_index, short_id  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
OUT_GRAPH = ROOT / "app" / "public" / "data" / "graphlearn-2027.json"
OUT_MANIFEST = ROOT / "data" / "manifest.json"

TOPIC_ID = "T11273"  # Advanced Graph Neural Networks
CONFERENCE = {"id": "GL27", "name": "GraphLearn 2027", "year": 2027, "fictional": True}
WORKS_FROM, WORKS_TO = 2019, 2026
N_REAL_SUBMISSIONS = 32
N_REVIEWERS = 72
MAX_AUTHORS_PER_WORK = 25  # hyper-authored papers create meaningless ties
MAX_WORKS_COUNT = 1500  # larger profiles are usually several people merged
REVIEWERS_PER_PAPER = 3
REVIEWER_LOAD = 4
SEED = 2027

SUB_SELECT = "id,display_name,publication_year,authorships,abstract_inverted_index,topics,cited_by_count,doi"
WORK_SELECT = "id,display_name,publication_year,authorships,primary_topic"
AUTHOR_SELECT = "id,display_name,orcid,works_count,cited_by_count,last_known_institutions"


def log(msg: str) -> None:
    print(msg, flush=True)


# OpenAlex sometimes lists a venue or organisation as an author
# ("Association for Computational Linguistics 2026"). They are not people and
# must not become shared co-authors.
ORG_AUTHOR = re.compile(
    r"\b(association|society|conference|proceedings|committee|consortium|workshop|"
    r"organi[sz]ation|organi[sz]ers?|collaboration|foundation)\b|\b(19|20)\d{2}\b",
    re.I,
)


def is_org_author(name: str | None) -> bool:
    return bool(ORG_AUTHOR.search(name or ""))


def clean_title(t: str | None) -> str:
    t = re.sub(r"<[^>]+>", "", t or "").strip()
    return re.sub(r"\s+", " ", t)


def pick_submissions(oa: OpenAlex) -> list[dict]:
    works = oa.works(
        f"primary_topic.id:{TOPIC_ID},publication_year:2025,type:article",
        SUB_SELECT,
        sort="cited_by_count:desc",
        max_pages=3,
    )
    chosen: list[dict] = []
    seen_titles: set[str] = set()
    for w in works:
        title = clean_title(w.get("display_name"))
        n = len(w.get("authorships") or [])
        abstract = abstract_from_index(w.get("abstract_inverted_index"))
        if not (2 <= n <= 8) or len(abstract) < 200:
            continue
        if re.search(r"\b(survey|review|tutorial)\b", title, re.I):
            continue
        key = title.lower()[:60]
        if key in seen_titles:
            continue
        seen_titles.add(key)
        chosen.append({**w, "_title": title, "_abstract": abstract})
        if len(chosen) == N_REAL_SUBMISSIONS:
            break
    return chosen


def pick_reviewer_pool(oa: OpenAlex) -> list[str]:
    groups = oa.group_by(
        "/works",
        f"primary_topic.id:{TOPIC_ID},publication_year:2022-2025",
        "authorships.author.id",
    )
    return [short_id(g["key"]) for g in groups if g.get("key")]


def main() -> None:
    rng = random.Random(SEED)
    oa = OpenAlex()
    log(f"OpenAlex key: {'yes' if oa.api_key else 'no (no-key daily budget)'}")

    # 1. Submissions ---------------------------------------------------------
    subs_raw = pick_submissions(oa)
    log(f"submissions (real): {len(subs_raw)}")
    submission_authors: set[str] = set()
    for w in subs_raw:
        for a in w["authorships"]:
            aid = short_id((a.get("author") or {}).get("id"))
            if aid:
                submission_authors.add(aid)

    # 2. Program committee ---------------------------------------------------
    pool = pick_reviewer_pool(oa)
    pool_info = {short_id(a["id"]): a for a in oa.authors_by_ids(pool[:200], AUTHOR_SELECT)}
    eligible = [
        a for a in pool
        if a in pool_info and 20 <= (pool_info[a].get("works_count") or 0) <= MAX_WORKS_COUNT
    ]
    top, rest = eligible[:60], eligible[60:]
    reviewers = top[:40] + rng.sample(rest, min(len(rest), N_REVIEWERS - 40))
    reviewers = reviewers[:N_REVIEWERS]
    log(f"reviewers (real): {len(reviewers)}")

    core_people = sorted(submission_authors | set(reviewers))
    info = {short_id(a["id"]): a for a in oa.authors_by_ids(core_people, AUTHOR_SELECT)}

    # 3. Publications of every core person -----------------------------------
    works: dict[str, dict] = {}
    person_works: dict[str, list[str]] = defaultdict(list)
    for i, pid in enumerate(core_people):
        if (info.get(pid, {}).get("works_count") or 0) > MAX_WORKS_COUNT * 3:
            continue
        rows = oa.works(
            f"authorships.author.id:{pid},publication_year:{WORKS_FROM}-{WORKS_TO}",
            WORK_SELECT,
            sort="publication_date:desc",
        )
        for w in rows:
            wid = short_id(w["id"])
            if wid not in works:
                works[wid] = w
            person_works[pid].append(wid)
        if (i + 1) % 50 == 0:
            log(f"  fetched works for {i + 1}/{len(core_people)} people")
    log(f"works fetched: {len(works)}; openalex calls {oa.calls}, cache hits {oa.cache_hits}, ${oa.cost_usd:.4f}")

    # 4. Derive co-authorship, affiliations, expertise -----------------------
    core = set(core_people)
    names: dict[str, str] = {}
    pair_works: dict[tuple[str, str], list[tuple[int, str]]] = defaultdict(list)
    ext_links: dict[str, set[str]] = defaultdict(set)
    affil: dict[tuple[str, str], list[int]] = defaultdict(list)
    institutions: dict[str, dict] = {}
    topic_counts: dict[str, Counter] = defaultdict(Counter)
    topics: dict[str, dict] = {}
    recent_titles: dict[str, list[str]] = defaultdict(list)

    for wid, w in works.items():
        auths = w.get("authorships") or []
        if len(auths) > MAX_AUTHORS_PER_WORK:
            continue
        year = int(w.get("publication_year") or 0)
        ids = []
        for a in auths:
            aid = short_id((a.get("author") or {}).get("id"))
            if not aid:
                continue
            if aid not in core and is_org_author((a.get("author") or {}).get("display_name")):
                continue
            names.setdefault(aid, (a.get("author") or {}).get("display_name") or aid)
            ids.append(aid)
            if aid in core:
                for inst in a.get("institutions") or []:
                    iid = short_id(inst.get("id"))
                    if iid:
                        institutions.setdefault(
                            iid, {"id": iid, "name": inst.get("display_name") or iid,
                                  "country": inst.get("country_code") or ""})
                        affil[(aid, iid)].append(year)
        ids = sorted(set(ids))
        core_here = [x for x in ids if x in core]
        pt = w.get("primary_topic") or {}
        tid = short_id(pt.get("id"))
        for x in core_here:
            if tid:
                topics.setdefault(tid, {"id": tid, "name": pt.get("display_name") or tid,
                                        "field": ((pt.get("field") or {}).get("display_name") or "")})
                topic_counts[x][tid] += 1
            if len(recent_titles[x]) < 20:
                recent_titles[x].append(clean_title(w.get("display_name")))
        for x in core_here:
            for y in ids:
                if y == x:
                    continue
                a, b = (x, y) if x < y else (y, x)
                pair_works[(a, b)].append((year, wid))
                if y not in core:
                    ext_links[y].add(x)

    # Keep an outside co-author only when they connect a reviewer to a
    # submission author: those are the people a hidden (two-hop) tie runs through.
    reviewer_set = set(reviewers)
    kept_external = {
        e for e, linked in ext_links.items()
        if any(x in reviewer_set for x in linked)
        and any(y in submission_authors and y != x for y in linked for x in linked if x in reviewer_set)
    }
    graph_people = core | kept_external

    coauthor_rows = []
    evidence_works: set[str] = set()
    for (a, b), lst in pair_works.items():
        if a not in graph_people or b not in graph_people:
            continue
        wids = sorted({wid for _, wid in lst})
        years = [y for y, _ in lst]
        coauthor_rows.append([a, b, len(wids), min(years), max(years), wids[:12]])
        evidence_works.update(wids[:12])

    authored_rows = []
    for wid in sorted(evidence_works):
        w = works[wid]
        for pos, a in enumerate(w.get("authorships") or []):
            aid = short_id((a.get("author") or {}).get("id"))
            if aid in graph_people:
                authored_rows.append([aid, wid, pos])

    affil_rows = [[p, i, min(ys), max(ys), len(ys)] for (p, i), ys in affil.items()]
    used_insts = {r[1] for r in affil_rows}

    # 5. Submissions and their authors ----------------------------------------
    submissions = []
    submitted_rows = []
    about_rows = []
    for n, w in enumerate(subs_raw, start=1):
        sid = f"S-{n:02d}"
        submissions.append({
            "id": sid,
            "title": w["_title"],
            "abstract": w["_abstract"][:1400],
            "sourceWork": short_id(w["id"]),
            "doi": w.get("doi") or "",
            "synthetic": False,
        })
        for pos, a in enumerate(w["authorships"]):
            aid = short_id((a.get("author") or {}).get("id"))
            if aid:
                submitted_rows.append([aid, sid, pos])
        for t in (w.get("topics") or [])[:3]:
            tid = short_id(t.get("id"))
            if tid:
                topics.setdefault(tid, {"id": tid, "name": t.get("display_name") or tid,
                                        "field": ((t.get("field") or {}).get("display_name") or "")})
                about_rows.append([sid, tid, round(float(t.get("score") or 0), 3)])

    # 6. Synthetic ring --------------------------------------------------------
    ring_ids = [m["id"] for m in synthetic.RING_MEMBERS]
    for inst in synthetic.RING_INSTITUTIONS:
        institutions[inst["id"]] = {**inst, "synthetic": True}
        used_insts.add(inst["id"])
    syn_people = synthetic.RING_MEMBERS + synthetic.RING_HUBS
    for p in syn_people:
        affil_rows.append([p["id"], p["inst"], 2021, 2026, 6])
    syn_works = synthetic.ring_works()
    syn_pairs: dict[tuple[str, str], list[tuple[int, str]]] = defaultdict(list)
    for w in syn_works:
        for pos, aid in enumerate(w["authors"]):
            authored_rows.append([aid, w["id"], pos])
        a, b = sorted(w["authors"])
        syn_pairs[(a, b)].append((w["year"], w["id"]))
    for (a, b), lst in syn_pairs.items():
        coauthor_rows.append([a, b, len(lst), min(y for y, _ in lst), max(y for y, _ in lst), [x for _, x in lst]])
    gnn_topic = TOPIC_ID
    for i, rs in enumerate(synthetic.RING_SUBMISSIONS):
        sid = f"S-{N_REAL_SUBMISSIONS + i + 1:02d}"
        submissions.append({"id": sid, "title": rs["title"], "abstract": rs["abstract"],
                            "sourceWork": "", "doi": "", "synthetic": True})
        submitted_rows.append([rs["author"], sid, 0])
        about_rows.append([sid, gnn_topic, 0.99])
    for idx, m in enumerate(synthetic.RING_MEMBERS):
        topic_counts[m["id"]][gnn_topic] += 12
        recent_titles[m["id"]] = synthetic.ring_profile_titles(idx)

    all_reviewers = reviewers + ring_ids
    author_ids = {r[0] for r in submitted_rows}

    # 7. Embeddings ------------------------------------------------------------
    sub_texts = [f"{s['title']}. {s['abstract']}" for s in submissions]
    rev_texts = [
        f"Research by {names.get(r) or next((p['name'] for p in syn_people if p['id'] == r), r)}: "
        + "; ".join(recent_titles.get(r, [])[:20])
        for r in all_reviewers
    ]
    log(f"embedding {len(sub_texts)} submissions and {len(rev_texts)} reviewer profiles with {EMBED_MODEL}")
    sub_vecs = embed(sub_texts)
    rev_vecs = embed(rev_texts)
    sub_vec = {s["id"]: v for s, v in zip(submissions, sub_vecs)}
    rev_vec = {r: v for r, v in zip(all_reviewers, rev_vecs)}

    # 8. Synthetic bids, declared conflicts, baseline assignment, scores -------
    sim = {(r, s["id"]): cosine(rev_vec[r], sub_vec[s["id"]]) for r in all_reviewers for s in submissions}
    sub_ids = [s["id"] for s in submissions]
    ring_sub = {rs["author"]: f"S-{N_REAL_SUBMISSIONS + i + 1:02d}" for i, rs in enumerate(synthetic.RING_SUBMISSIONS)}
    authors_of: dict[str, set[str]] = defaultdict(set)
    for aid, sid, _ in submitted_rows:
        authors_of[sid].add(aid)

    bids: dict[tuple[str, str], str] = {}
    for r in reviewers:
        ranked = sorted((s for s in sub_ids if r not in authors_of[s] and s not in ring_sub.values()),
                        key=lambda s: -sim[(r, s)])
        top_k = ranked[:12]
        n_bids = rng.randint(4, 8)
        chosen = rng.sample(top_k, min(n_bids, len(top_k)))
        for s in chosen:
            bids[(r, s)] = "eager" if ranked.index(s) < 3 else "willing"
    for i, m in enumerate(ring_ids):
        for j in (1, 2):
            target_author = ring_ids[(i + j) % len(ring_ids)]
            bids[(m, ring_sub[target_author])] = "eager"
        for s in rng.sample([s for s in sub_ids if s not in ring_sub.values()], 2):
            bids[(m, s)] = "willing"
    # One honest, well-matched reviewer also bids on each ring paper. Their
    # score is the independent opinion the ring's scores can be compared with.
    for s in ring_sub.values():
        honest = max((r for r in reviewers if (r, s) not in bids), key=lambda r: sim[(r, s)])
        bids[(honest, s)] = "eager"

    # Declared conflicts: people list about half of their recent co-authors,
    # and never the indirect ties. Ring members declare nothing.
    declared = []
    coauthor_index: dict[str, list[tuple[str, int]]] = defaultdict(list)
    for a, b, _, _, last, _ in coauthor_rows:
        coauthor_index[a].append((b, last))
        coauthor_index[b].append((a, last))
    for r in reviewers:
        for other, last in coauthor_index.get(r, []):
            if other in author_ids and last >= CONFERENCE["year"] - 3 and rng.random() < 0.5:
                declared.append([r, other])

    declared_set = {(a, b) for a, b in declared}
    load: Counter = Counter()
    candidates = []
    for s in sub_ids:
        for r in all_reviewers:
            if r in authors_of[s]:
                continue
            if any((r, a) in declared_set for a in authors_of[s]):
                continue
            bonus = {"eager": 0.15, "willing": 0.07}.get(bids.get((r, s), ""), 0.0)
            candidates.append((sim[(r, s)] + bonus, r, s))
    candidates.sort(reverse=True)
    assigned: dict[str, list[str]] = defaultdict(list)
    for score, r, s in candidates:
        if len(assigned[s]) >= REVIEWERS_PER_PAPER or load[r] >= REVIEWER_LOAD:
            continue
        assigned[s].append(r)
        load[r] += 1

    quality = {s: rng.uniform(4.5, 7.6) for s in sub_ids}
    for s in ring_sub.values():
        quality[s] = 3.6
    review_rows = []
    for s, rs in assigned.items():
        for r in rs:
            if r in ring_ids and s in ring_sub.values():
                score = rng.choice([9, 9, 10])
                conf = 5
            else:
                score = max(1, min(10, round(quality[s] + rng.gauss(0, 1.1))))
                conf = rng.randint(2, 5)
            review_rows.append([r, s, score, conf])

    # 9. Assemble the graph ------------------------------------------------------
    people = []
    for pid in sorted(graph_people | {p["id"] for p in syn_people}):
        syn = next((p for p in syn_people if p["id"] == pid), None)
        a = info.get(pid, {})
        last_inst = (a.get("last_known_institutions") or [{}])
        last_inst = last_inst[0] if last_inst else {}
        people.append({
            "id": pid,
            "name": syn["name"] if syn else (a.get("display_name") or names.get(pid) or pid),
            "orcid": (a.get("orcid") or "").replace("https://orcid.org/", ""),
            "worksCount": int(a.get("works_count") or 0),
            "citedBy": int(a.get("cited_by_count") or 0),
            "institution": (next(i["name"] for i in synthetic.RING_INSTITUTIONS if i["id"] == syn["inst"])
                            if syn else (last_inst.get("display_name") or "")),
            "reviewer": pid in all_reviewers,
            "author": pid in author_ids,
            "external": pid not in core and not syn,
            "synthetic": bool(syn),
        })

    expert_rows = []
    for pid in all_reviewers:
        for tid, cnt in topic_counts.get(pid, Counter()).most_common(8):
            expert_rows.append([pid, tid, cnt])
    used_topics = {r[1] for r in expert_rows} | {r[1] for r in about_rows}

    work_nodes = [
        {"id": wid, "title": clean_title(works[wid].get("display_name")),
         "year": int(works[wid].get("publication_year") or 0),
         "nAuthors": len(works[wid].get("authorships") or []), "synthetic": False}
        for wid in sorted(evidence_works)
    ] + [{"id": w["id"], "title": w["title"], "year": w["year"], "nAuthors": 2, "synthetic": True}
         for w in syn_works]

    def q3(v: list[float]) -> list[float]:
        return [round(x, 4) for x in v]

    graph = {
        "meta": {
            "conference": CONFERENCE,
            "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "source": "OpenAlex (CC0) + labelled synthetic layer",
            "topic": {"id": TOPIC_ID, "name": "Advanced Graph Neural Networks"},
            "worksWindow": [WORKS_FROM, WORKS_TO],
            "maxAuthorsPerWork": MAX_AUTHORS_PER_WORK,
            "seed": SEED,
            "embedding": {"model": EMBED_MODEL, "dim": DIM},
            "reviewersPerPaper": REVIEWERS_PER_PAPER,
            "reviewerLoad": REVIEWER_LOAD,
            "synthetic": [
                "reviewer bids", "first-round assignment (topic matching)", "review scores",
                "declared-conflict lists", "collusion ring members, hubs, institutions and their papers",
            ],
        },
        "nodes": {
            "Conference": [CONFERENCE],
            "Person": people,
            "Institution": sorted((institutions[i] for i in used_insts), key=lambda x: x["id"]),
            "Topic": sorted((topics[t] for t in used_topics if t in topics), key=lambda x: x["id"]),
            "Work": work_nodes,
            "Submission": submissions,
        },
        "rels": {
            "AUTHORED": authored_rows,
            "COAUTHOR": coauthor_rows,
            "AFFILIATED": affil_rows,
            "EXPERT_IN": expert_rows,
            "ABOUT": about_rows,
            "SUBMITTED": submitted_rows,
            "BID": [[r, s, lvl] for (r, s), lvl in sorted(bids.items())],
            "REVIEWED": review_rows,
            "DECLARED_CONFLICT": declared,
        },
        "vectors": {
            "Reviewer": {r: q3(v) for r, v in rev_vec.items()},
            "Submission": {s: q3(v) for s, v in sub_vec.items()},
        },
    }

    OUT_GRAPH.parent.mkdir(parents=True, exist_ok=True)
    OUT_GRAPH.write_text(json.dumps(graph, separators=(",", ":"), ensure_ascii=False))
    counts = {k: len(v) for k, v in graph["nodes"].items()}
    rel_counts = {k: len(v) for k, v in graph["rels"].items()}
    manifest = {
        "generatedAt": graph["meta"]["generatedAt"],
        "nodes": counts,
        "relationships": rel_counts,
        "openalex": {"calls": oa.calls, "cacheHits": oa.cache_hits, "costUsd": round(oa.cost_usd, 4),
                     "keyUsed": bool(oa.api_key)},
        "settings": {k: graph["meta"][k] for k in ("topic", "worksWindow", "maxAuthorsPerWork", "seed",
                                                    "embedding", "reviewersPerPaper", "reviewerLoad")},
        "baselineAssignment": {s: rs for s, rs in sorted(assigned.items())},
    }
    OUT_MANIFEST.write_text(json.dumps(manifest, indent=2))
    size_kb = OUT_GRAPH.stat().st_size // 1024
    log(f"wrote {OUT_GRAPH.relative_to(ROOT)} ({size_kb} KB)")
    log("nodes: " + ", ".join(f"{k} {v}" for k, v in counts.items()))
    log("rels:  " + ", ".join(f"{k} {v}" for k, v in rel_counts.items()))
    ring_assign = [(s, r) for s, rs in assigned.items() for r in rs if r in ring_ids and s in ring_sub.values()]
    log(f"ring members assigned to ring papers by topic matching: {len(ring_assign)}")


if __name__ == "__main__":
    try:
        main()
    except BudgetExhausted as exc:
        print(f"\nStopped: {exc}", file=sys.stderr)
        sys.exit(2)
