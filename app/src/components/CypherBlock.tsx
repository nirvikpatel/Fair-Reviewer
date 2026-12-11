import { Play } from "lucide-react";
import { queryInfo } from "../graph/queries";
import { go } from "../lib/router";
import { Code } from "./Code";
import { Button } from "./ui";

export const CONSOLE_KEY = "fair-reviewer.console";

export function openInConsole(cypher: string, params: Record<string, unknown> = {}) {
  sessionStorage.setItem(CONSOLE_KEY, JSON.stringify({ cypher, params }));
  go("query");
}

/** The Cypher behind a result, with a button to run it in the console. */
export function CypherBlock({ name, params, cypher: raw }: { name?: string; params?: Record<string, unknown>; cypher?: string }) {
  const info = name ? queryInfo(name) : undefined;
  const cypher = raw || info?.cypher || "";
  if (!cypher) return null;
  const p = params && Object.keys(params).length ? params : undefined;
  return (
    <div className="space-y-2">
      {info?.description && <p className="text-[13px] text-muted-foreground">{info.description}</p>}
      <Code code={cypher} caption={info ? `${info.file} · ${info.name}` : "cypher"} />
      {p && <div className="font-mono text-xs text-muted-foreground">params {JSON.stringify(p)}</div>}
      <Button size="sm" onClick={() => openInConsole(cypher, p || {})}>
        <Play size={13} /> Run in the Cypher console
      </Button>
    </div>
  );
}
