import { m } from "motion/react";

/** Four reviewers favouring each other in a loop; a dot keeps travelling the cycle. */
const PTS = [
  { x: 150, y: 40, label: "Reviewer A" },
  { x: 260, y: 150, label: "Reviewer B" },
  { x: 150, y: 260, label: "Reviewer C" },
  { x: 40, y: 150, label: "Reviewer D" },
];
const LOOP = "M150 40 Q 225 75 260 150 Q 225 225 150 260 Q 75 225 40 150 Q 75 75 150 40 Z";

export function RingLoop() {
  return (
    <svg viewBox="-80 -10 460 320" className="h-auto w-full max-w-[460px]" role="img" aria-label="Four reviewers favouring each other in a cycle">
      <m.path
        d={LOOP}
        fill="none"
        stroke="var(--loop)"
        strokeWidth="1.5"
        initial={{ pathLength: 0 }}
        whileInView={{ pathLength: 1 }}
        viewport={{ once: true, amount: 0.6 }}
        transition={{ duration: 1.2, ease: "easeInOut" }}
      />
      <circle r="5" fill="var(--loop)">
        <animateMotion dur="4s" repeatCount="indefinite" path={LOOP} rotate="auto" />
      </circle>
      {PTS.map((p) => (
        <g key={p.label}>
          <circle cx={p.x} cy={p.y} r="10" fill="var(--background)" stroke="var(--loop)" strokeWidth="1.5" />
          <text
            x={p.x}
            y={p.y + (p.y < 100 ? -18 : p.y > 200 ? 30 : 4)}
            dx={p.x > 200 ? 18 : p.x < 100 ? -18 : 0}
            textAnchor={p.x > 200 ? "start" : p.x < 100 ? "end" : "middle"}
            fontSize="11.5"
            fill="var(--muted-foreground)"
          >
            {p.label}
          </text>
        </g>
      ))}
      <text x="150" y="146" textAnchor="middle" fontSize="22" fontWeight="600" fill="var(--foreground)">
        9.4 vs 4.0
      </text>
      <text x="150" y="166" textAnchor="middle" fontSize="11" fill="var(--muted-foreground)">
        ring score vs. everyone else
      </text>
    </svg>
  );
}
