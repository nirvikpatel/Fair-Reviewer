import { Fragment, type ReactNode } from "react";
import { ArrowDown, ArrowRight } from "lucide-react";
import { cx } from "./ui";
import { FACTS } from "../content/facts";

/** The system at a glance: what runs in the browser, on Cloudflare, and at OpenAlex. */
export function ArchitectureDiagram() {
  const box = "fill-background stroke-border";
  return (
    <svg viewBox="0 0 960 470" className="h-auto w-full" role="img" aria-label="Architecture: the browser runs the Relate graph; Cloudflare serves files and a budgeted AI API; OpenAlex provides data">
      <defs>
        <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10 z" fill="var(--muted-foreground)" />
        </marker>
      </defs>

      {/* Browser */}
      <rect x="10" y="10" width="420" height="450" rx="14" className="fill-subtle stroke-border" />
      <text x="30" y="40" fontSize="13" fontWeight="600" fill="var(--foreground)">The chair's browser</text>
      <text x="30" y="58" fontSize="11.5" fill="var(--muted-foreground)">all reviewing data and every query stay here</text>

      <rect x="30" y="80" width="380" height="70" rx="10" className={box} />
      <text x="50" y="108" fontSize="13" fontWeight="600" fill="var(--foreground)">Dashboard (React)</text>
      <text x="50" y="128" fontSize="11.5" fill="var(--muted-foreground)">conflicts, assignment, ring alert, AI tools, audit log</text>

      <rect x="30" y="200" width="380" height="96" rx="10" fill="var(--background)" stroke="var(--foreground)" />
      <text x="50" y="228" fontSize="13" fontWeight="600" fill="var(--foreground)">Web Worker: Relate (WebAssembly)</text>
      <text x="50" y="248" fontSize="11.5" fill="var(--muted-foreground)">{FACTS.nodes.toLocaleString("en-US")} nodes · {FACTS.relationships.toLocaleString("en-US")} relationships in memory</text>
      <text x="50" y="266" fontSize="11.5" fill="var(--muted-foreground)">Cypher rules, cycles, SHORTEST paths, vector index</text>
      <text x="50" y="284" fontSize="11.5" fill="var(--muted-foreground)">audit ledger written into the same graph</text>

      <rect x="30" y="346" width="380" height="94" rx="10" className={box} />
      <text x="50" y="374" fontSize="13" fontWeight="600" fill="var(--foreground)">AI tools run locally</text>
      <text x="50" y="394" fontSize="11.5" fill="var(--muted-foreground)">find_entity, next_hops, check_conflict, …</text>
      <text x="50" y="412" fontSize="11.5" fill="var(--muted-foreground)">each fact gets an evidence id and a Cypher re-check</text>
      <text x="50" y="430" fontSize="11.5" fill="var(--muted-foreground)">only the question and tool results go to the API</text>

      <line x1="220" y1="150" x2="220" y2="198" stroke="var(--muted-foreground)" strokeWidth="1.25" markerEnd="url(#arr)" markerStart="url(#arr)" />
      <text x="230" y="178" fontSize="11" fill="var(--muted-foreground)">Cypher queries</text>
      <line x1="220" y1="296" x2="220" y2="344" stroke="var(--muted-foreground)" strokeWidth="1.25" markerEnd="url(#arr)" markerStart="url(#arr)" />

      {/* Cloudflare */}
      <rect x="520" y="10" width="430" height="300" rx="14" className="fill-subtle stroke-border" />
      <text x="540" y="40" fontSize="13" fontWeight="600" fill="var(--foreground)">Cloudflare</text>
      <text x="540" y="58" fontSize="11.5" fill="var(--muted-foreground)">no database, no user data stored</text>

      <rect x="540" y="80" width="390" height="54" rx="10" className={box} />
      <text x="560" y="103" fontSize="13" fontWeight="600" fill="var(--foreground)">Static assets</text>
      <text x="560" y="121" fontSize="11.5" fill="var(--muted-foreground)">app, Relate engine (.wasm), graph file · strict CSP</text>

      <rect x="540" y="152" width="190" height="140" rx="10" fill="var(--background)" stroke="var(--foreground)" />
      <text x="556" y="176" fontSize="13" fontWeight="600" fill="var(--foreground)">Worker API</text>
      <text x="556" y="196" fontSize="11.5" fill="var(--muted-foreground)">validates every request</text>
      <text x="556" y="214" fontSize="11.5" fill="var(--muted-foreground)">signs assistant turns</text>
      <text x="556" y="232" fontSize="11.5" fill="var(--muted-foreground)">fixed prompt and tools</text>
      <text x="556" y="250" fontSize="11.5" fill="var(--muted-foreground)">per-visitor rate limits</text>

      <rect x="750" y="152" width="180" height="62" rx="10" className={box} />
      <text x="766" y="176" fontSize="13" fontWeight="600" fill="var(--foreground)">Durable Object</text>
      <text x="766" y="196" fontSize="11.5" fill="var(--muted-foreground)">hard $5/day AI budget</text>

      <rect x="750" y="230" width="180" height="62" rx="10" className={box} />
      <text x="766" y="254" fontSize="13" fontWeight="600" fill="var(--foreground)">Workers AI</text>
      <text x="766" y="274" fontSize="11.5" fill="var(--muted-foreground)">gpt-oss-120b · bge-small</text>

      <line x1="730" y1="183" x2="748" y2="183" stroke="var(--muted-foreground)" strokeWidth="1.25" markerEnd="url(#arr)" />
      <line x1="730" y1="261" x2="748" y2="261" stroke="var(--muted-foreground)" strokeWidth="1.25" markerEnd="url(#arr)" />

      {/* OpenAlex */}
      <rect x="520" y="350" width="430" height="110" rx="14" className="fill-subtle stroke-border" />
      <text x="540" y="380" fontSize="13" fontWeight="600" fill="var(--foreground)">OpenAlex (public, CC0)</text>
      <text x="540" y="400" fontSize="11.5" fill="var(--muted-foreground)">source of every real publication and co-author</text>
      <text x="540" y="420" fontSize="11.5" fill="var(--muted-foreground)">offline: a Python builder writes the graph file and conference.rl</text>
      <text x="540" y="440" fontSize="11.5" fill="var(--muted-foreground)">live: "add a researcher" looks people up directly</text>

      {/* Cross arrows */}
      <path d="M410 115 L538 107" stroke="var(--muted-foreground)" strokeWidth="1.25" fill="none" markerEnd="url(#arr)" />
      <text x="436" y="100" fontSize="11" fill="var(--muted-foreground)">download once</text>
      <path d="M410 390 C 470 390, 470 222, 538 222" stroke="var(--muted-foreground)" strokeWidth="1.25" fill="none" markerEnd="url(#arr)" />
      <path d="M410 420 C 470 420, 470 410, 518 410" stroke="var(--muted-foreground)" strokeWidth="1.25" fill="none" markerEnd="url(#arr)" strokeDasharray="4 4" />
    </svg>
  );
}

/** A horizontal (wrapping) sequence of steps with arrows between them. */
export function Flow({ steps, accent }: { steps: { title: string; text: ReactNode }[]; accent?: number }) {
  return (
    <div className="flex flex-col items-stretch gap-2 lg:flex-row">
      {steps.map((s, i) => (
        <Fragment key={s.title}>
          <div className={cx("flex-1 rounded-lg border bg-background p-3.5", accent === i && "border-foreground")}>
            <div className="font-mono text-[11px] text-muted-foreground">{String(i + 1).padStart(2, "0")}</div>
            <div className="mt-1 text-sm font-medium">{s.title}</div>
            <div className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{s.text}</div>
          </div>
          {i < steps.length - 1 && (
            <div className="flex justify-center self-center text-muted-foreground">
              <ArrowRight size={16} className="hidden lg:block" />
              <ArrowDown size={16} className="lg:hidden" />
            </div>
          )}
        </Fragment>
      ))}
    </div>
  );
}

/** The graph model as a small labelled diagram. */
export function ModelDiagram() {
  const node = (x: number, y: number, label: string, sub?: string, strong?: boolean) => (
    <g>
      <rect x={x - 66} y={y - 24} width="132" height="48" rx="8" fill="var(--background)" stroke={strong ? "var(--foreground)" : "var(--border)"} strokeWidth={strong ? 1.5 : 1} />
      <text x={x} y={sub ? y - 2 : y + 5} textAnchor="middle" fontSize="13" fontWeight="600" fill="var(--foreground)">{label}</text>
      {sub && <text x={x} y={y + 14} textAnchor="middle" fontSize="10.5" fill="var(--muted-foreground)" className="font-mono">{sub}</text>}
    </g>
  );
  const label = (x: number, y: number, text: string, anchor: "start" | "middle" | "end" = "middle") => (
    <text x={x} y={y} textAnchor={anchor} fontSize="11" fill="var(--muted-foreground)" className="font-mono">{text}</text>
  );
  const line = (d: string, color = "var(--muted-foreground)", dashed = false) => (
    <path d={d} stroke={color} strokeWidth="1.25" fill="none" markerEnd="url(#m-arr)" strokeDasharray={dashed ? "4 4" : undefined} />
  );
  return (
    <svg viewBox="0 0 900 380" className="h-auto w-full" role="img" aria-label="Graph model: Person, Submission, Work, Institution and Topic nodes and their relationships">
      <defs>
        <marker id="m-arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10 z" fill="var(--muted-foreground)" />
        </marker>
      </defs>
      {/* Person -> Work */}
      {line("M190 166 L190 92")}
      {label(200, 132, "AUTHORED", "start")}
      {/* Person -> Institution */}
      {line("M190 214 L190 300")}
      {label(200, 262, "AFFILIATED", "start")}
      {/* COAUTHOR self loop, left */}
      {line("M124 182 C 60 150, 50 232, 122 204", "var(--tie)")}
      {label(52, 160, "COAUTHOR", "middle")}
      {/* FAVORED self loop, upper right */}
      {line("M232 166 C 262 112, 300 130, 258 172", "var(--loop)")}
      {label(300, 120, "FAVORED (derived)", "start")}
      {/* Person -> Submission */}
      {line("M256 190 L 382 190")}
      {label(319, 178, "SUBMITTED")}
      {label(319, 210, "BID · REVIEWED")}
      {/* Submission -> Topic */}
      {line("M516 190 L 682 190")}
      {label(600, 180, "ABOUT")}
      {/* Person -> Topic, below */}
      {line("M236 214 C 300 335, 640 335, 730 216")}
      {label(486, 318, "EXPERT_IN")}
      {node(190, 190, "Person", ":Reviewer :Author", true)}
      {node(450, 190, "Submission", undefined, true)}
      {node(190, 66, "Work")}
      {node(190, 326, "Institution")}
      {node(750, 190, "Topic")}
    </svg>
  );
}
