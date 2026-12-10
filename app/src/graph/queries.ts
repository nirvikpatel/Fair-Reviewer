/**
 * The app's Cypher lives in /queries/*.cypher, the same files scripts/verify.py
 * runs against data/conference.rl. Each query is a block that starts with
 * `// name: <name>`; the comment lines after it describe it.
 */
import conflictsSrc from "../../../queries/conflicts.cypher?raw";
import ringsSrc from "../../../queries/rings.cypher?raw";
import matchingSrc from "../../../queries/matching.cypher?raw";

export interface NamedQuery {
  name: string;
  file: string;
  description: string;
  cypher: string;
}

function parse(src: string, file: string): NamedQuery[] {
  const out: NamedQuery[] = [];
  for (const block of src.split(/;\s*\n/)) {
    const m = block.match(/\/\/\s*name:\s*([\w-]+)/);
    if (!m) continue;
    const lines = block.split("\n");
    const description = lines
      .filter((l) => l.trim().startsWith("//") && !/name:/.test(l))
      .map((l) => l.trim().replace(/^\/\/\s?/, ""))
      .join(" ");
    const cypher = lines.filter((l) => !l.trim().startsWith("//")).join("\n").trim().replace(/;\s*$/, "");
    out.push({ name: m[1], file, description, cypher });
  }
  return out;
}

export const QUERIES: NamedQuery[] = [
  ...parse(conflictsSrc, "queries/conflicts.cypher"),
  ...parse(ringsSrc, "queries/rings.cypher"),
  ...parse(matchingSrc, "queries/matching.cypher"),
];

const byName = new Map(QUERIES.map((q) => [q.name, q]));

export function q(name: string): string {
  const found = byName.get(name);
  if (!found) throw new Error(`unknown query ${name}`);
  return found.cypher;
}

export function queryInfo(name: string): NamedQuery | undefined {
  return byName.get(name);
}

/** Split a script on ';' at line ends, dropping // comment lines. */
export function splitStatements(script: string): string[] {
  return script
    .split("\n")
    .filter((l) => !l.trim().startsWith("//"))
    .join("\n")
    .split(/;\s*(?:\n|$)/)
    .map((s) => s.trim())
    .filter(Boolean);
}
