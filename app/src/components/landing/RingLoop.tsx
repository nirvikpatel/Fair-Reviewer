import { m } from "motion/react";

/**
 * Four reviewers favouring each other in a loop: each arrow is "asked to review the next one's paper,
 * then scored it". A dot keeps travelling the cycle. The people are generic; the scores are the demo's.
 *
 * Everything sits on one circle: the arrows are arcs of it and the dot follows the same circle,
 * so the dot always rides on the line. The score labels sit outside the circle, clear of the line.
 */
const C = { x: 200, y: 190 };
const R = 134;
/** Degrees of arc left free after a node and before the next one, so arrows start and stop clear of the circles. */
const START = 8;
const END = 9.5;
const LABEL_GAP = 16;

/** A point on a circle around C, with 0 degrees at the top and angles growing clockwise. */
function at(deg: number, r = R) {
  const a = (deg * Math.PI) / 180;
  return { x: C.x + r * Math.sin(a), y: C.y - r * Math.cos(a) };
}
const f = (n: number) => n.toFixed(1);

const NODES = [
  { deg: 0, label: "Reviewer A", dx: 0, dy: -26, anchor: "middle" },
  { deg: 90, label: "Reviewer B", dx: 24, dy: 5.5, anchor: "start" },
  { deg: 180, label: "Reviewer C", dx: 0, dy: 38, anchor: "middle" },
  { deg: 270, label: "Reviewer D", dx: -24, dy: 5.5, anchor: "end" },
] as const;

const SCORES = ["scored 9", "scored 9", "scored 9", "scored 10"];

const ARCS = SCORES.map((score, i) => {
  const a = at(i * 90 + START);
  const b = at((i + 1) * 90 - END);
  // The label's nearest corner sits LABEL_GAP outside the circle at the arc's midpoint.
  const mid = at(i * 90 + 45, R + LABEL_GAP);
  const right = i < 2;
  const below = i === 1 || i === 2;
  return {
    d: `M${f(a.x)} ${f(a.y)} A${R} ${R} 0 0 1 ${f(b.x)} ${f(b.y)}`,
    score,
    lx: mid.x,
    ly: below ? mid.y + 11 : mid.y,
    anchor: (right ? "start" : "end") as "start" | "end",
  };
});

const top = at(0);
const bottom = at(180);
const LOOP = `M${f(top.x)} ${f(top.y)} A${R} ${R} 0 1 1 ${f(bottom.x)} ${f(bottom.y)} A${R} ${R} 0 1 1 ${f(top.x)} ${f(top.y)}`;

export function RingLoop() {
  return (
    <svg
      viewBox="-54 0 508 388"
      className="h-auto w-full max-w-[560px]"
      role="img"
      aria-label="Four reviewers who scored each other's papers 9 or 10 in a loop; everyone else gave the same papers 4.0 on average"
    >
      <defs>
        <marker id="ring-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10 z" fill="var(--loop)" />
        </marker>
      </defs>
      {ARCS.map((a, i) => (
        <g key={a.d}>
          <m.path
            d={a.d}
            fill="none"
            stroke="var(--loop)"
            strokeWidth="2.5"
            strokeLinecap="round"
            markerEnd="url(#ring-arrow)"
            initial={{ pathLength: 0, opacity: 0 }}
            whileInView={{ pathLength: 1, opacity: 1 }}
            viewport={{ once: true, amount: 0.5 }}
            transition={{ duration: 0.5, delay: 0.2 + i * 0.25, ease: "easeInOut" }}
          />
          <text x={f(a.lx)} y={f(a.ly)} textAnchor={a.anchor} fontSize="15" fontWeight="600" fill="var(--loop)">{a.score}</text>
        </g>
      ))}
      <circle r="5.5" fill="var(--loop)" className="motion-reduce:hidden">
        <animateMotion dur="5s" repeatCount="indefinite" path={LOOP} />
      </circle>
      {NODES.map((n) => {
        const p = at(n.deg);
        return (
          <g key={n.label}>
            <circle cx={f(p.x)} cy={f(p.y)} r="14" fill="var(--loop-soft)" stroke="var(--loop)" strokeWidth="1.75" strokeDasharray="3 2" />
            <text x={f(p.x + n.dx)} y={f(p.y + n.dy)} textAnchor={n.anchor} fontSize="16" fontWeight="600" fill="var(--foreground)">{n.label}</text>
          </g>
        );
      })}
      <text x={C.x} y={C.y - 4} textAnchor="middle" fontSize="46" fontWeight="650" fill="var(--loop)" letterSpacing="-1.5">9.4</text>
      <text x={C.x} y={C.y + 20} textAnchor="middle" fontSize="14" fill="var(--muted-foreground)">average score from each other</text>
      <text x={C.x} y={C.y + 52} textAnchor="middle" fontSize="16" fontWeight="600" fill="var(--foreground)">vs 4.0 from everyone else</text>
    </svg>
  );
}
