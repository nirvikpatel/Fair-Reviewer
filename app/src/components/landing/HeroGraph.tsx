import { m } from "motion/react";

/**
 * The hero illustration: a reviewer and an author who never wrote together,
 * connected through two shared co-authors. The links draw in one after the
 * other, then the hidden tie is marked.
 */
const NODES = [
  { id: "r", x: 70, y: 190, label: "Reviewer", sub: "on the committee" },
  { id: "c1", x: 230, y: 92, label: "Co-author", sub: "wrote with both" },
  { id: "c2", x: 230, y: 288, label: "Co-author", sub: "wrote with both" },
  { id: "a", x: 390, y: 190, label: "Author", sub: "of the paper" },
  { id: "p", x: 520, y: 190, label: "Paper", sub: "S-12" },
];

const EDGES = [
  { d: "M70 190 L230 92", delay: 0.7, tone: "tie" },
  { d: "M70 190 L230 288", delay: 0.85, tone: "tie" },
  { d: "M230 92 L390 190", delay: 1.0, tone: "tie" },
  { d: "M230 288 L390 190", delay: 1.15, tone: "tie" },
  { d: "M390 190 L520 190", delay: 1.3, tone: "plain" },
];

export function HeroGraph() {
  return (
    <svg viewBox="0 30 600 330" className="h-auto w-full" role="img" aria-label="A reviewer connected to an author through two shared co-authors">
      {/* The direct link that does not exist */}
      <m.path
        d="M70 190 L390 190"
        stroke="var(--border)"
        strokeWidth="1.5"
        strokeDasharray="3 6"
        fill="none"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.5, duration: 0.6 }}
      />
      <m.g initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.6, duration: 0.4 }}>
        <rect x="160" y="176" width="140" height="28" rx="6" fill="var(--background)" stroke="var(--border)" />
        <text x="230" y="194" textAnchor="middle" fontSize="12" fill="var(--muted-foreground)">
          never wrote together
        </text>
      </m.g>

      {EDGES.map((e) => (
        <m.path
          key={e.d}
          d={e.d}
          fill="none"
          stroke={e.tone === "tie" ? "var(--tie)" : "var(--ring)"}
          strokeWidth="1.75"
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ delay: e.delay, duration: 0.5, ease: "easeOut" }}
        />
      ))}

      {NODES.map((n, i) => (
        <m.g key={n.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + i * 0.08, duration: 0.4 }}>
          <circle
            cx={n.x}
            cy={n.y}
            r={n.id === "p" ? 0 : 9}
            fill="var(--background)"
            stroke={n.id === "c1" || n.id === "c2" ? "var(--tie)" : "var(--foreground)"}
            strokeWidth="1.75"
          />
          {n.id === "p" && <rect x={n.x - 13} y={n.y - 16} width="26" height="32" rx="3" fill="var(--muted)" stroke="var(--foreground)" strokeWidth="1.5" />}
          <text x={n.x} y={n.y + (n.id === "c1" ? -36 : 34)} textAnchor="middle" fontSize="13" fontWeight="600" fill="var(--foreground)">
            {n.label}
          </text>
          <text x={n.x} y={n.y + (n.id === "c1" ? -20 : 50)} textAnchor="middle" fontSize="11.5" fill="var(--muted-foreground)">
            {n.sub}
          </text>
        </m.g>
      ))}

      {/* The verdict */}
      <m.g initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 2.0, duration: 0.35 }} style={{ transformOrigin: "70px 190px" }}>
        <circle cx="70" cy="190" r="16" fill="none" stroke="var(--conflict)" strokeWidth="1.5" />
        <rect x="8" y="254" width="124" height="26" rx="13" fill="var(--conflict-soft)" />
        <text x="70" y="271" textAnchor="middle" fontSize="12" fontWeight="600" fill="var(--conflict)">
          Hidden tie found
        </text>
      </m.g>
    </svg>
  );
}
