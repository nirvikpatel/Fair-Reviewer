import { Fragment, useState, type ReactNode } from "react";
import { Check, Copy } from "lucide-react";
import { cx } from "./ui";

const KEYWORDS = new Set(
  "MATCH OPTIONAL WHERE RETURN WITH AS AND OR NOT IN UNWIND ORDER BY DESC ASC LIMIT SKIP CREATE MERGE SET DELETE EXISTS COUNT CASE WHEN THEN ELSE END DISTINCT SEARCH VECTOR FULLTEXT INDEX FOR ON SCORE SHORTEST ALL NONE ANY CALL IS NULL TRUE FALSE IF CONSTRAINT REQUIRE UNIQUE OPTIONS".split(" "),
);

/** Very small Cypher highlighter that returns React nodes (no HTML strings). */
export function highlight(code: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\/\/[^\n]*)|('(?:[^'\\]|\\.)*')|(\$\w+)|(:[A-Z][A-Za-z_]*)|(\b[A-Za-z_]+\b)/g;
  let last = 0;
  let i = 0;
  for (const m of code.matchAll(re)) {
    if (m.index! > last) out.push(code.slice(last, m.index));
    const [tok, com, str, param, label, word] = m;
    const key = i++;
    if (com) out.push(<span key={key} className="code-com">{com}</span>);
    else if (str) out.push(<span key={key} className="code-str">{str}</span>);
    else if (param) out.push(<span key={key} className="code-param">{param}</span>);
    else if (label) out.push(<span key={key} className="code-label">{label}</span>);
    else if (word && KEYWORDS.has(word.toUpperCase()) && word === word.toUpperCase()) out.push(<span key={key} className="code-kw">{word}</span>);
    else out.push(<Fragment key={key}>{tok}</Fragment>);
    last = m.index! + tok.length;
  }
  if (last < code.length) out.push(code.slice(last));
  return out;
}

export function Code({ code, className, caption }: { code: string; className?: string; caption?: ReactNode }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className={cx("overflow-hidden rounded-lg border bg-subtle", className)}>
      {caption !== undefined && (
        <div className="flex items-center justify-between border-b px-3 py-1.5 text-xs text-muted-foreground">
          <span className="font-mono">{caption}</span>
          <button
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-accent hover:text-foreground"
            onClick={() => {
              navigator.clipboard?.writeText(code).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1200);
              });
            }}
          >
            {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? "Copied" : "Copy"}
          </button>
        </div>
      )}
      <pre className="overflow-x-auto p-3.5 font-mono text-[12.5px] leading-relaxed text-foreground">
        <code>{highlight(code)}</code>
      </pre>
    </div>
  );
}
