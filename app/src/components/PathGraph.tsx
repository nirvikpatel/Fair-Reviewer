import { useEffect, useRef } from "react";
import cytoscape, { type Core, type ElementDefinition } from "cytoscape";
import type { EvidenceGraph, GNode } from "../graph/evidence";

const NODE: Record<GNode["kind"], { border: string; fill: string }> = {
  reviewer: { border: "#171717", fill: "#ffffff" },
  author: { border: "#2563eb", fill: "#ffffff" },
  submission: { border: "#171717", fill: "#f5f5f5" },
  institution: { border: "#a3a3a3", fill: "#fafafa" },
  person: { border: "#d97706", fill: "#fffbeb" },
  work: { border: "#d4d4d4", fill: "#ffffff" },
  ring: { border: "#7c3aed", fill: "#f5f3ff" },
};
const EDGE = { conflict: "#dc2626", soft: "#d97706", plain: "#d4d4d4", ring: "#7c3aed", fair: "#16a34a" };

/** Left-to-right layers by distance from the first node, so the graph reads like a chain of evidence. */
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
      pos[id] = { x: ncols === 1 ? width / 2 : 90 + (d * (width - 180)) / (ncols - 1), y: ((i + 1) * height) / (ids.length + 1) };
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

/** Ring members on an outer circle (or everything, if there are none); the rest in the middle. */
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

export function PathGraph({ data, height = 320, layout = "chain", onSelect, edgeLabels = true, legend = true }: {
  data: EvidenceGraph;
  height?: number;
  layout?: "chain" | "circle";
  onSelect?: (id: string) => void;
  edgeLabels?: boolean;
  legend?: boolean;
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
          fill: NODE[n.kind].fill,
          border: NODE[n.kind].border,
          dashed: n.synthetic ? "dashed" : "solid",
        },
      })),
      ...data.edges.map((e) => ({
        data: {
          id: e.id, source: e.source, target: e.target, label: e.label, color: EDGE[e.kind],
          style: e.kind === "soft" ? "dashed" : "solid", arrow: e.kind === "ring" ? "triangle" : "none",
          width: e.emphasis === "strong" ? 3.25 : e.kind === "plain" ? 1.25 : 1.75,
          opacity: e.emphasis === "faded" ? 0.3 : 1,
        },
      })),
    ];
    const W = Math.max(width, 680);
    const H = Math.max(height, layout === "chain" ? maxColumn(data) * 60 + 40 : 420);
    const positions = layout === "chain" ? layered(data, W, H) : ringed(data, W, H);
    const instance = cytoscape({
      container: ref.current,
      elements,
      minZoom: 0.3,
      maxZoom: 2,
      boxSelectionEnabled: false,
      autoungrabify: false,
      layout: { name: "preset", positions, padding: 24 },
      style: [
        {
          selector: "node",
          style: {
            shape: "round-rectangle",
            width: 148,
            height: 44,
            "background-color": "data(fill)",
            "border-color": "data(border)",
            "border-width": 1.25,
            "border-style": "data(dashed)" as never,
            label: "data(label)",
            color: "#171717",
            "font-size": 11,
            "font-family": "Geist Variable, ui-sans-serif, system-ui, sans-serif",
            "text-wrap": "wrap",
            "text-max-width": "136px",
            "text-valign": "center",
            "text-halign": "center",
            "line-height": 1.3,
          },
        },
        {
          selector: "edge",
          style: {
            width: "data(width)" as never,
            opacity: "data(opacity)" as never,
            "line-color": "data(color)",
            "line-style": "data(style)" as never,
            "curve-style": "bezier",
            "target-arrow-shape": "data(arrow)" as never,
            "target-arrow-color": "data(color)",
            "arrow-scale": 0.9,
            label: edgeLabels ? "data(label)" : "",
            "font-size": 9.5,
            color: "#525252",
            "font-family": "Geist Variable, ui-sans-serif, system-ui, sans-serif",
            "text-background-color": "#ffffff",
            "text-background-opacity": 1,
            "text-background-padding": "2px",
            "text-rotation": "autorotate",
          },
        },
        { selector: "node:selected", style: { "border-width": 2.5 } },
      ],
    });
    instance.on("tap", "node", (ev) => onSelect?.(ev.target.id()));
    instance.fit(undefined, 20);
    cy.current = instance;
    return () => {
      instance.destroy();
      cy.current = null;
    };
  }, [data, height, layout, onSelect, edgeLabels]);

  return (
    <div className="relative overflow-hidden rounded-lg border bg-background dot-bg">
      <div ref={ref} style={{ height }} role="img" aria-label="Graph of the evidence" />
      {legend && <Legend />}
    </div>
  );
}

function Legend() {
  const items: [string, string][] = [
    ["Reviewer", NODE.reviewer.border],
    ["Author", NODE.author.border],
    ["Shared co-author", NODE.person.border],
    ["Institution", NODE.institution.border],
    ["Ring member", NODE.ring.border],
  ];
  return (
    <div className="pointer-events-none absolute bottom-2 left-2 flex flex-wrap gap-x-3 gap-y-1 rounded-md border bg-background/90 px-2 py-1 text-[11px] text-muted-foreground">
      {items.map(([l, c]) => (
        <span key={l} className="flex items-center gap-1">
          <span className="inline-block h-2 w-2 rounded-sm border" style={{ borderColor: c }} />
          {l}
        </span>
      ))}
      <span className="flex items-center gap-1">
        <span className="inline-block h-2 w-3 rounded-sm border border-dashed border-muted-foreground" /> fictional
      </span>
    </div>
  );
}
