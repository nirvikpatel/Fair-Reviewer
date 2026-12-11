import { m } from "motion/react";

/**
 * Four reviewers favouring each other in a loop: each arrow is "asked to review the next one's paper,
 * then scored it". A dot keeps travelling the cycle. The people are generic; the scores are the demo's.
 */
const NODES = [
  { x: 200, y: 52, label: "Reviewer A", dx: 0, dy: -24, anchor: "middle" },
  { x: 348, y: 186, label: "Reviewer B", dx: 22, dy: 5, anchor: "start" },
  { x: 200, y: 320, label: "Reviewer C", dx: 0, dy: 36, anchor: "middle" },
  { x: 52, y: 186, label: "Reviewer D", dx: -22, dy: 5, anchor: "end" },
] as const;
const ARCS = [
  { d: "M216 58 Q 306 74 340 168", score: "scored 9", lx: 330, ly: 78 },
  { d: "M342 204 Q 306 298 216 314", score: "scored 9", lx: 330, ly: 306 },
  { d: "M184 314 Q 94 298 58 204", score: "scored 9", lx: 70, ly: 306 },
  { d: "M58 168 Q 94 74 184 58", score: "scored 10", lx: 70, ly: 78 },
];
const LOOP = "M200 52 Q 306 70 348 186 Q 306 302 200 320 Q 94 302 52 186 Q 94 70 200 52 Z";

export function RingLoop() {
  return (
    <svg viewBox="-60 0 520 372" className="h-auto w-full max-w-[560px]" role="img" aria-label="Four reviewers who scored each other's papers 9 or 10 in a loop; everyone else gave the same papers 4.0 on average">
      <defs>
        <marker id="ring-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10 z" fill="var(--loop)" />
        </marker>
      </defs>
      {ARCS.map((a, i) => (
        <g key={a.d}>
          <m.path
            d={a.d}
            fill="none"
            stroke="var(--loop)"
            strokeWidth="2"
            markerEnd="url(#ring-arrow)"
            initial={{ pathLength: 0, opacity: 0 }}
            whileInView={{ pathLength: 1, opacity: 1 }}
            viewport={{ once: true, amount: 0.5 }}
            transition={{ duration: 0.5, delay: 0.2 + i * 0.25, ease: "easeInOut" }}
          />
          <text x={a.lx} y={a.ly} textAnchor="middle" fontSize="13" fontWeight="600" fill="var(--loop)">{a.score}</text>
        </g>
      ))}
      <circle r="5" fill="var(--loop)">
        <animateMotion dur="5s" repeatCount="indefinite" path={LOOP} />
      </circle>
      {NODES.map((p) => (
        <g key={p.label}>
          <circle cx={p.x} cy={p.y} r="13" fill="var(--loop-soft)" stroke="var(--loop)" strokeWidth="1.75" strokeDasharray="3 2" />
          <text x={p.x + p.dx} y={p.y + p.dy} textAnchor={p.anchor} fontSize="14" fontWeight="600" fill="var(--foreground)">{p.label}</text>
        </g>
      ))}
      <text x="200" y="182" textAnchor="middle" fontSize="44" fontWeight="650" fill="var(--loop)" letterSpacing="-1.5">9.4</text>
      <text x="200" y="204" textAnchor="middle" fontSize="13" fill="var(--muted-foreground)">average score from each other</text>
      <text x="200" y="236" textAnchor="middle" fontSize="15" fontWeight="600" fill="var(--foreground)">vs 4.0 from everyone else</text>
    </svg>
  );
}
