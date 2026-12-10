import { useEffect, useRef } from "react";
import cytoscape, { type Core, type ElementDefinition } from "cytoscape";
import type { EvidenceGraph, GNode } from "../graph/evidence";

const NODE_COLORS: Record<GNode["kind"], { bg: string; border: string }> = {
  reviewer: { bg: "#1e1b4b", border: "#818cf8" },
  author: { bg: "#082f49", border: "#38bdf8" },
  submission: { bg: "#052e2b", border: "#2dd4bf" },
  institution: { bg: "#1e293b", border: "#94a3b8" },
  person: { bg: "#2a1d05", border: "#fbbf24" },
  work: { bg: "#1f2937", border: "#6b7280" },
  ring: { bg: "#3b0a3f", border: "#e879f9" },
};

const EDGE_COLORS = { conflict: "#fb7185", soft: "#fbbf24", plain: "#64748b", ring: "#e879f9", fair: "#34d399" };

/** Left-to-right layers by distance from the first node: reads like a chain of evidence. */
function layered(g: EvidenceGraph, width: number, height: number) {
  const adj = new Map<string, string[]>();
  for (const e of g.edges) {
    adj.set(e.source, [...(adj.get(e.source) || []), e.target]);
    adj.set(e.target, [...(adj.get(e.target) || []), e.source]);
  }
  const root = g.nodes[0]?.id;
  const depth = new Map<string, number>([[root, 0]]);
  const queue = [root];
  while (queue.length) {
    const n = queue.shift()!;
    for (const m of adj.get(n) || []) {
      if (!depth.has(m)) {
        depth.set(m, (depth.get(n) || 0) + 1);
        queue.push(m);
      }
    }
  }
  // Submissions always sit in the last column.
  const max = Math.max(0, ...depth.values());
  for (const n of g.nodes) if (n.kind === "submission") depth.set(n.id, Math.max(max, depth.get(n.id) || 0));
  const cols = new Map<number, string[]>();
  for (const n of g.nodes) {
    const d = depth.get(n.id) ?? max + 1;
    cols.set(d, [...(cols.get(d) || []), n.id]);
  }
  const ncols = Math.max(...cols.keys()) + 1;
  const pos: Record<string, { x: number; y: number }> = {};
  for (const [d, ids] of cols) {
    ids.forEach((id, i) => {
      pos[id] = {
        x: ncols === 1 ? width / 2 : 90 + (d * (width - 180)) / (ncols - 1),
        y: ((i + 1) * height) / (ids.length + 1),
      };
    });
  }
  return pos;
}

function maxColumn(g: EvidenceGraph): number {
  const pos = layered(g, 1000, 1000);
  const cols = new Map<number, number>();
  for (const p of Object.values(pos)) cols.set(Math.round(p.x), (cols.get(Math.round(p.x)) || 0) + 1);
  return Math.max(1, ...cols.values());
}

/** Ring members (or everything, if there are none) on an outer circle; the rest grouped in the middle. */
function ringed(g: EvidenceGraph, width: number, height: number) {
  const outer = g.nodes.filter((n) => n.kind === "ring");
  const ring = outer.length >= 2 ? outer : g.nodes;
  const inner = outer.length >= 2 ? g.nodes.filter((n) => n.kind !== "ring") : [];
  const cx = width / 2;
  const cy = height / 2;
  const rx = Math.max(120, width / 2 - 95);
  const ry = Math.max(80, height / 2 - 50);
  const pos: Record<string, { x: number; y: number }> = {};
  ring.forEach((n, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / ring.length + (ring.length === 4 ? Math.PI / 4 : 0);
    pos[n.id] = { x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) };
  });
  inner.forEach((n, i) => {
    pos[n.id] = inner.length <= 3
      ? { x: cx + (i - (inner.length - 1) / 2) * Math.max(160, Math.min(175, rx * 0.7)), y: cy }
      : { x: cx, y: cy + (i - (inner.length - 1) / 2) * 62 };
  });
  return pos;
}

export function PathGraph({ data, height = 320, layout = "chain", onSelect, edgeLabels = true }: {
  data: EvidenceGraph;
  height?: number;
  layout?: "chain" | "circle";
  onSelect?: (id: string) => void;
  edgeLabels?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const cy = useRef<Core | null>(null);

  useEffect(() => {
    if (!ref.current) return;
    const width = ref.current.clientWidth || 640;
    const elements: ElementDefinition[] = [
      ...data.nodes.map((n) => ({
        data: {
          id: n.id,
          label: n.sub ? `${n.label}\n${n.sub}` : n.label,
          bg: NODE_COLORS[n.kind].bg,
          border: NODE_COLORS[n.kind].border,
          dashed: n.synthetic ? "dashed" : "solid",
        },
      })),
      ...data.edges.map((e) => ({
        data: { id: e.id, source: e.source, target: e.target, label: e.label, color: EDGE_COLORS[e.kind], style: e.kind === "soft" ? "dashed" : "solid", arrow: e.kind === "ring" ? "triangle" : "none" },
      })),
    ];
    // Lay out on a canvas big enough for the nodes, then let fit() zoom to the container.
    const W = Math.max(width, 680);
    const tallest = layout === "chain" ? maxColumn(data) : 0;
    const H = Math.max(height, layout === "chain" ? tallest * 60 + 40 : 420);
    const positions = layout === "chain" ? layered(data, W, H) : ringed(data, W, H);
    const instance = cytoscape({
      container: ref.current,
      elements,
      minZoom: 0.3,
      maxZoom: 2.2,
      boxSelectionEnabled: false,
      layout: { name: "preset", positions, padding: 24 },
      style: [
        {
          selector: "node",
          style: {
            shape: "round-rectangle",
            width: 150,
            height: 46,
            "background-color": "data(bg)",
            "border-color": "data(border)",
            "border-width": 1.5,
            "border-style": "data(dashed)" as never,
            label: "data(label)",
            color: "#e2e8f0",
            "font-size": 11,
            "font-family": "Inter, ui-sans-serif, system-ui, sans-serif",
            "text-wrap": "wrap",
            "text-max-width": "140px",
            "text-valign": "center",
            "text-halign": "center",
            "line-height": 1.25,
          },
        },
        {
          selector: "edge",
          style: {
            width: 2,
            "line-color": "data(color)",
            "line-style": "data(style)" as never,
            "curve-style": "bezier",
            "target-arrow-shape": "data(arrow)" as never,
            "target-arrow-color": "data(color)",
            label: edgeLabels ? "data(label)" : "",
            "font-size": 9.5,
            color: "#cbd5e1",
            "text-background-color": "#0b1120",
            "text-background-opacity": 0.92,
            "text-background-padding": "3px",
            "text-background-shape": "roundrectangle",
            "text-rotation": "autorotate",
          },
        },
        { selector: "node:selected", style: { "border-width": 3, "border-color": "#ffffff" } },
      ],
    });
    instance.on("tap", "node", (ev) => onSelect?.(ev.target.id()));
    instance.fit(undefined, 24);
    cy.current = instance;
    return () => {
      instance.destroy();
      cy.current = null;
    };
  }, [data, height, layout, onSelect, edgeLabels]);

  return (
    <div className="relative overflow-hidden rounded-xl border border-white/[0.07] bg-ink-950/60 dots-bg">
      <div ref={ref} style={{ height }} role="img" aria-label="Evidence graph" />
      <Legend />
    </div>
  );
}

function Legend() {
  const items: [string, string][] = [
    ["Reviewer", NODE_COLORS.reviewer.border],
    ["Author", NODE_COLORS.author.border],
    ["Submission", NODE_COLORS.submission.border],
    ["Co-author", NODE_COLORS.person.border],
    ["Institution", NODE_COLORS.institution.border],
    ["Ring member", NODE_COLORS.ring.border],
  ];
  return (
    <div className="pointer-events-none absolute bottom-2 left-2 flex flex-wrap gap-x-3 gap-y-1 rounded-lg bg-ink-950/80 px-2 py-1 text-[10px] text-slate-400">
      {items.map(([l, c]) => (
        <span key={l} className="flex items-center gap-1">
          <span className="inline-block h-2 w-2 rounded-sm" style={{ background: c }} />
          {l}
        </span>
      ))}
      <span className="flex items-center gap-1">
        <span className="inline-block h-2 w-3 rounded-sm border border-dashed border-slate-400" /> synthetic
      </span>
    </div>
  );
}
