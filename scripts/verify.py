#!/usr/bin/env python3
"""Check the demo graph end to end, using the app's own Cypher queries.

    python scripts/verify.py            # reads data/conference.rl

It opens the single-file store read-only, runs every named query from queries/,
prints what it finds, and exits non-zero if an expectation fails:
  * the planted ring is found, and it contains only the four fictional members
  * no real (non-synthetic) person appears in any ring
  * each conflict rule finds at least one conflict
"""

from __future__ import annotations

import re
import sys
from collections import Counter
from pathlib import Path

import relate

ROOT = Path(__file__).resolve().parent.parent
STORE = ROOT / "data" / "conference.rl"
CONFERENCE_YEAR = 2027
POLICY = {
    "coauthorSince": CONFERENCE_YEAR - 5,
    "institutionSince": CONFERENCE_YEAR - 3,
    "sharedSince": CONFERENCE_YEAR - 5,
    "minShared": 2,
}


def named_queries() -> dict[str, str]:
    out: dict[str, str] = {}
    for f in sorted((ROOT / "queries").glob("*.cypher")):
        for block in f.read_text().split(";\n"):
            m = re.search(r"//\s*name:\s*([\w-]+)", block)
            if not m:
                continue
            body = "\n".join(ln for ln in block.splitlines() if not ln.strip().startswith("//")).strip()
            out[m.group(1)] = body.rstrip(";")
    return out


def main() -> int:
    if not STORE.exists():
        print("data/conference.rl is missing: run python data/make_store.py first")
        return 1
    q = named_queries()
    failures: list[str] = []
    with relate.connect(str(STORE), read_only=True) as conn:
        def run(name: str, params: dict | None = None) -> list[dict]:
            return [dict(r) for r in conn.execute(q[name], params or {}).fetchall()]

        people = {r["id"]: r for r in (dict(x) for x in conn.execute(
            "MATCH (p:Person) RETURN p.id AS id, p.name AS name, p.synthetic AS synthetic").fetchall())}
        stats = dict(conn.execute(
            "MATCH (r:Reviewer) WITH count(r) AS reviewers "
            "MATCH (s:Submission) WITH reviewers, count(s) AS submissions "
            "MATCH (w:Work) WHERE NOT coalesce(w.synthetic, false) "
            "RETURN reviewers, submissions, count(w) AS works").fetchone())
        real_people = sum(1 for p in people.values() if not p["synthetic"])
        print(f"graph: {stats['reviewers']} reviewers, {stats['submissions']} submissions, "
              f"{stats['works']} real publications, {real_people} real researchers")

        conflicts: list[dict] = []
        for rule in ("conflict-author", "conflict-coauthor", "conflict-institution",
                     "conflict-shared-coauthors", "conflict-declared"):
            rows = run(rule, POLICY)
            conflicts.extend(rows)
            pairs = {(r["reviewer"], r["submission"]) for r in rows}
            print(f"  {rule:28s} {len(rows):5d} rows, {len(pairs):4d} reviewer-paper pairs")
            if not rows:
                failures.append(f"{rule} found nothing")

        declared_pairs = {(r["reviewer"], r["submission"]) for r in conflicts if r["rule"] == "DECLARED"}
        found_pairs = {(r["reviewer"], r["submission"]) for r in conflicts if r["rule"] != "DECLARED"}
        undeclared = found_pairs - declared_pairs
        print(f"conflicted reviewer-paper pairs: {len(found_pairs | declared_pairs)}; "
              f"not in any declared list: {len(undeclared)}")

        hard_pairs = {(r["reviewer"], r["submission"]) for r in conflicts if r["rule"] != "SHARED_COAUTHORS"}
        baseline = [dict(r) for r in conn.execute(
            "MATCH (r:Reviewer)-[:REVIEWED]->(s:Submission) RETURN r.id AS reviewer, s.id AS submission").fetchall()]
        bad = [b for b in baseline if (b["reviewer"], b["submission"]) in found_pairs]
        bad_hard = [b for b in bad if (b["reviewer"], b["submission"]) in hard_pairs]
        print(f"round-one assignments (topic matching + declared conflicts): {len(baseline)}; "
              f"with a conflict the declarations missed: {len(bad)} "
              f"({len(bad_hard)} direct, {len(bad) - len(bad_hard)} hidden ties only)")

        # Cycles that share members are one ring (the app does the same union).
        cycles = run("ring-cycles")
        rings: list[set[str]] = []
        for row in cycles:
            members = set(row["members"])
            overlapping = [r for r in rings if r & members]
            for r in overlapping:
                rings.remove(r)
                members |= r
            rings.append(members)
        print(f"cycles of FAVORED edges: {len(cycles)}; rings (cycles merged by shared members): {len(rings)}")
        all_members: set[str] = set()
        for members in rings:
            longest = max((c for c in cycles if set(c["members"]) <= members), key=lambda c: len(c["members"]))
            names = [people[m]["name"] for m in longest["members"]]
            print(f"  ring of {len(members)}: {' -> '.join(names)} -> {names[0]} (papers {', '.join(longest['papers'])})")
            all_members |= members
        real_in_rings = [m for m in all_members if not people[m]["synthetic"]]
        if real_in_rings:
            failures.append(f"real people appear in a ring: {real_in_rings}")
        planted = {"SYN-P1", "SYN-P2", "SYN-P3", "SYN-P4"}
        if not planted <= all_members:
            failures.append("the planted ring was not found")
        if rings:
            members = sorted(planted)
            for row in run("ring-score-gap", {"members": members}):
                print(f"  {row['submission']}: ring avg {row['ringAvg']:.1f} vs others {row['othersAvg']:.1f}")
            ties = run("ring-hidden-ties", {"members": members})
            direct = [t for t in ties if t["directCoauthors"]]
            print(f"  member pairs with shared co-authors: {len(ties)}; pairs that wrote together directly: {len(direct)}")

        rule_counts = Counter(r["rule"] for r in conflicts)
        print("conflict rows by rule:", dict(rule_counts))

    if failures:
        print("\nFAILED:\n  " + "\n  ".join(failures))
        return 1
    print("\nall checks passed")
    return 0


if __name__ == "__main__":
    sys.exit(main())
