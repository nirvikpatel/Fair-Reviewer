import { useEffect, useRef, useState } from "react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { Pause, Play, RotateCcw } from "lucide-react";
import { cx } from "../ui";

/**
 * The hero: a five-step story of how a hidden conflict slips past the usual check
 * and how Fair Reviewer catches it. Written for people who have never seen peer
 * review. The people are made up.
 */
const STEPS = [
  { caption: "Maya writes a research paper and sends it to a conference.", ms: 2800 },
  { caption: "The conference asks Sam, another expert, to review it and give it a score.", ms: 3000 },
  { caption: "Sam and Maya have never written a paper together, so the usual check says: no conflict.", ms: 3600 },
  { caption: "But Sam and Maya have both written papers with Lee and Kim. They are closer than they look.", ms: 3600 },
  { caption: "Fair Reviewer follows these links and flags it: Sam should not judge Maya's paper. It picks another reviewer.", ms: 6000 },
] as const;

const SR_STORY = STEPS.map((s, i) => `${i + 1}. ${s.caption}`).join(" ");

function Person({ x, y, r = 22, initial, name, role, show, tone = "plain" }: {
  x: number; y: number; r?: number; initial: string; name: string; role?: string; show: boolean; tone?: "plain" | "link" | "flag";
}) {
  const stroke = tone === "link" ? "var(--tie)" : tone === "flag" ? "var(--conflict)" : "var(--foreground)";
  return (
    <m.g initial={false} animate={{ opacity: show ? 1 : 0, scale: show ? 1 : 0.85 }} transition={{ duration: 0.45 }} style={{ transformOrigin: `${x}px ${y}px` }}>
      <circle cx={x} cy={y} r={r} fill="var(--background)" stroke={stroke} strokeWidth="2" />
      <text x={x} y={y + 5} textAnchor="middle" fontSize={r > 20 ? 15 : 13} fontWeight="600" fill={stroke}>
        {initial}
      </text>
      <text x={x} y={y + r + 18} textAnchor="middle" fontSize="13.5" fontWeight="600" fill="var(--foreground)">
        {name}
      </text>
      {role && (
        <text x={x} y={y + r + 34} textAnchor="middle" fontSize="11.5" fill="var(--muted-foreground)">
          {role}
        </text>
      )}
    </m.g>
  );
}

function Pill({ x, y, text, tone, show }: { x: number; y: number; text: string; tone: "muted" | "ok" | "flag" | "link"; show: boolean }) {
  const w = text.length * 6.6 + 22;
  const style = {
    muted: { fill: "var(--background)", stroke: "var(--border)", color: "var(--muted-foreground)" },
    ok: { fill: "var(--clean-soft)", stroke: "var(--clean-soft)", color: "var(--clean)" },
    flag: { fill: "var(--conflict-soft)", stroke: "var(--conflict-soft)", color: "var(--conflict)" },
    link: { fill: "var(--background)", stroke: "var(--tie)", color: "var(--tie)" },
  }[tone];
  return (
    <m.g initial={false} animate={{ opacity: show ? 1 : 0, y: show ? 0 : 4 }} transition={{ duration: 0.4 }}>
      <rect x={x - w / 2} y={y - 13} width={w} height="26" rx="13" fill={style.fill} stroke={style.stroke} />
      <text x={x} y={y + 4.5} textAnchor="middle" fontSize="12" fontWeight="600" fill={style.color}>
        {text}
      </text>
    </m.g>
  );
}

function Line({ d, show, color, dash, width = 2, delay = 0 }: { d: string; show: boolean; color: string; dash?: string; width?: number; delay?: number }) {
  return (
    <m.path
      d={d}
      fill="none"
      stroke={color}
      strokeWidth={width}
      strokeLinecap="round"
      strokeDasharray={dash}
      initial={false}
      animate={{ pathLength: show ? 1 : 0, opacity: show ? 1 : 0 }}
      transition={{ duration: show ? 0.7 : 0.25, delay: show ? delay : 0, ease: "easeOut" }}
    />
  );
}

export function HeroStory() {
  const reduce = useReducedMotion();
  const [step, setStep] = useState(reduce ? STEPS.length - 1 : 0);
  const [playing, setPlaying] = useState(!reduce);
  const [hover, setHover] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    if (!playing || hover) return;
    timer.current = window.setTimeout(() => setStep((s) => (s + 1) % STEPS.length), STEPS[step].ms);
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [step, playing, hover]);

  const at = (k: number) => step >= k;
  const flagged = at(4);

  return (
    <div className="flex flex-col" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <div className="flex items-center justify-between gap-3 px-1">
        <div className="text-[13px] font-medium">How a hidden conflict slips through</div>
        <div className="flex items-center gap-1">
          <button
            className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
            onClick={() => setPlaying((p) => !p)}
            aria-label={playing ? "Pause the story" : "Play the story"}
          >
            {playing ? <Pause size={14} /> : <Play size={14} />}
          </button>
          <button
            className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
            onClick={() => {
              setStep(0);
              setPlaying(true);
            }}
            aria-label="Start the story again"
          >
            <RotateCcw size={14} />
          </button>
        </div>
      </div>

      <svg viewBox="0 0 600 390" className="mt-2 h-auto w-full" role="img" aria-label={`An example. ${SR_STORY}`}>
        {/* 1. Maya wrote the paper */}
        <Line d="M500 176 L500 104" show={at(0)} color="var(--foreground)" width={1.75} delay={0.25} />
        <m.g initial={false} animate={{ opacity: at(0) ? 1 : 0 }} transition={{ duration: 0.4, delay: 0.3 }}>
          <text x="512" y="146" fontSize="11.5" fill="var(--muted-foreground)">wrote</text>
        </m.g>
        <m.g initial={false} animate={{ opacity: at(0) ? 1 : 0, y: at(0) ? 0 : 6 }} transition={{ duration: 0.45 }}>
          <rect x="484" y="52" width="32" height="42" rx="4" fill="var(--background)" stroke="var(--foreground)" strokeWidth="1.75" />
          <path d="M492 64 H508 M492 72 H508 M492 80 H502" stroke="var(--muted-foreground)" strokeWidth="1.5" strokeLinecap="round" />
          <text x="500" y="40" textAnchor="middle" fontSize="12.5" fontWeight="600" fill="var(--foreground)">Maya's paper</text>
        </m.g>
        <Person x={500} y={200} initial="M" name="Maya" role="the author" show={at(0)} />

        {/* 2. Sam is asked to review it */}
        <Line d="M120 186 L480 84" show={at(1)} color={flagged ? "var(--conflict)" : "var(--muted-foreground)"} dash="6 6" width={1.75} delay={0.3} />
        <Pill x={292} y={124} text={flagged ? "should not review" : "asked to review"} tone={flagged ? "flag" : "muted"} show={at(1)} />
        <Person x={100} y={200} initial="S" name="Sam" role="the reviewer" show={at(1)} tone={flagged ? "flag" : "plain"} />
        <m.circle
          cx={100}
          cy={200}
          r={30}
          fill="none"
          stroke="var(--conflict)"
          strokeWidth="1.5"
          initial={false}
          animate={{ opacity: flagged ? 1 : 0, scale: flagged ? 1 : 0.8 }}
          transition={{ duration: 0.5 }}
          style={{ transformOrigin: "100px 200px" }}
        />

        {/* 3. They never wrote together: the usual check passes */}
        <Line d="M126 200 L474 200" show={at(2)} color="var(--border)" dash="2 6" width={2} />
        <Pill x={300} y={200} text="never wrote together" tone="muted" show={at(2)} />
        <Pill x={100} y={290} text={flagged ? "Fair Reviewer: conflict" : "Usual check: OK"} tone={flagged ? "flag" : "ok"} show={at(2)} />

        {/* 4. Both wrote with Lee and Kim */}
        <Line d="M120 212 L282 288" show={at(3)} color="var(--tie)" delay={0.1} />
        <Line d="M318 288 L480 212" show={at(3)} color="var(--tie)" delay={0.35} />
        <Line d="M116 216 L282 352" show={at(3)} color="var(--tie)" delay={0.6} />
        <Line d="M318 352 L484 216" show={at(3)} color="var(--tie)" delay={0.85} />
        <Person x={300} y={296} r={17} initial="L" name="" show={at(3)} tone="link" />
        <Person x={300} y={358} r={17} initial="K" name="" show={at(3)} tone="link" />
        <m.g initial={false} animate={{ opacity: at(3) ? 1 : 0 }} transition={{ duration: 0.4, delay: 0.5 }}>
          <text x="328" y="300" fontSize="12.5" fontWeight="600" fill="var(--foreground)">Lee</text>
          <text x="328" y="362" fontSize="12.5" fontWeight="600" fill="var(--foreground)">Kim</text>
          <text x="440" y="340" textAnchor="middle" fontSize="11.5" fill="var(--tie)">wrote papers</text>
          <text x="440" y="355" textAnchor="middle" fontSize="11.5" fill="var(--tie)">with both</text>
        </m.g>
      </svg>

      <div className="mt-1 min-h-[3.5rem] px-1" aria-hidden="true">
        <AnimatePresence mode="wait">
          <m.p
            key={step}
            className={cx("text-[15px] font-medium leading-snug", step === STEPS.length - 1 && "text-conflict")}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.3 }}
          >
            {STEPS[step].caption}
          </m.p>
        </AnimatePresence>
      </div>

      <div className="mt-3 flex items-center gap-2 px-1">
        {STEPS.map((_, i) => (
          <button
            key={i}
            onClick={() => {
              setStep(i);
              setPlaying(false);
            }}
            className="group flex-1 py-1.5"
            aria-label={`Step ${i + 1} of ${STEPS.length}`}
            aria-current={i === step ? "step" : undefined}
          >
            <span className={cx("block h-1 rounded-full transition-colors", i <= step ? "bg-foreground" : "bg-muted group-hover:bg-muted-foreground/40")} />
          </button>
        ))}
        <span className="ml-1 w-9 text-right font-mono text-[11px] text-muted-foreground tabular-nums">{step + 1}/{STEPS.length}</span>
      </div>
    </div>
  );
}
