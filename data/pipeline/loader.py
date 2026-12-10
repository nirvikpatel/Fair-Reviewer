"""Load the demo graph JSON into a Relate store.

The browser app (app/src/graph/loader.ts) runs the same statements in the same
order, so data/conference.rl and the in-browser graph hold identical data.
"""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
QUERIES = ROOT / "queries"

NODE_LABELS = ["Conference", "Person", "Institution", "Topic", "Work", "Submission"]

# (type, start label, end label, property names after the two ids)
REL_SPECS = [
    ("AUTHORED", "Person", "Work", ["position"]),
    ("COAUTHOR", "Person", "Person", ["count", "firstYear", "lastYear", "works"]),
    ("AFFILIATED", "Person", "Institution", ["firstYear", "lastYear", "papers"]),
    ("EXPERT_IN", "Person", "Topic", ["works"]),
    ("ABOUT", "Submission", "Topic", ["score"]),
    ("SUBMITTED", "Person", "Submission", ["position"]),
    ("BID", "Person", "Submission", ["level"]),
    ("REVIEWED", "Person", "Submission", ["score", "confidence"]),
    ("DECLARED_CONFLICT", "Person", "Person", []),
]


def statements(script: str) -> list[str]:
    """Split a .cypher file on ';', dropping // comment lines."""
    lines = [ln for ln in script.splitlines() if not ln.strip().startswith("//")]
    return [s.strip() for s in "\n".join(lines).split(";") if s.strip()]


def rel_statement(rel_type: str, start: str, end: str, props: list[str]) -> str:
    assignments = ", ".join(f"{p}: row[{i + 2}]" for i, p in enumerate(props))
    prop_map = f" {{{assignments}}}" if assignments else ""
    return (
        f"UNWIND $rows AS row "
        f"MATCH (a:{start} {{id: row[0]}}) MATCH (b:{end} {{id: row[1]}}) "
        f"CREATE (a)-[:{rel_type}{prop_map}]->(b)"
    )


def load(conn, graph: dict, batch: int = 2000) -> dict:
    for stmt in statements((QUERIES / "schema.cypher").read_text()):
        conn.execute(stmt)
    for label in NODE_LABELS:
        rows = graph["nodes"].get(label, [])
        for i in range(0, len(rows), batch):
            conn.execute(f"UNWIND $rows AS row CREATE (n:{label}) SET n = row", {"rows": rows[i : i + batch]})
    for rel_type, start, end, props in REL_SPECS:
        rows = graph["rels"].get(rel_type, [])
        stmt = rel_statement(rel_type, start, end, props)
        for i in range(0, len(rows), batch):
            conn.execute(stmt, {"rows": rows[i : i + batch]})

    dim = graph["meta"]["embedding"]["dim"]
    for label, key, prop in (("Person", "Reviewer", "expertise"), ("Submission", "Submission", "embedding")):
        rows = [{"id": k, "v": v} for k, v in graph["vectors"][key].items()]
        conn.execute(
            f"UNWIND $rows AS row MATCH (n:{label} {{id: row.id}}) SET n.{prop} = vector(row.v, {dim}, FLOAT32)",
            {"rows": rows},
        )
    for stmt in statements((QUERIES / "derive.cypher").read_text()):
        conn.execute(stmt)
    conn.execute(
        "CREATE VECTOR INDEX reviewer_expertise IF NOT EXISTS FOR (p:Reviewer) ON (p.expertise) "
        f"OPTIONS {{indexConfig: {{`vector.dimensions`: {dim}, `vector.similarity_function`: 'cosine'}}}}"
    )
    counts = conn.execute("MATCH (n) RETURN count(n) AS nodes").fetchone()["nodes"]
    rels = conn.execute("MATCH ()-[r]->() RETURN count(r) AS rels").fetchone()["rels"]
    return {"nodes": counts, "relationships": rels}


def load_file(conn, path: Path) -> dict:
    return load(conn, json.loads(Path(path).read_text()))
