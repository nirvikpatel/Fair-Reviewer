import type { ReactNode } from "react";
import { FlaskConical, Info } from "lucide-react";
import type { Rule } from "../graph/model";
import { RULES } from "../graph/model";

export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

export function PageHeader({ eyebrow, title, children, actions }: { eyebrow?: string; title: ReactNode; children?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="max-w-3xl">
        {eyebrow && <div className="label mb-2 text-brand-300">{eyebrow}</div>}
        <h1 className="text-2xl font-semibold tracking-tight text-white md:text-[28px]">{title}</h1>
        {children && <div className="mt-2 text-[15px] leading-relaxed text-slate-400">{children}</div>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function Card({ children, className, glow }: { children: ReactNode; className?: string; glow?: "brand" | "ring" }) {
  return <section className={cx("card card-pad", glow === "brand" && "glow-brand", glow === "ring" && "glow-ring", className)}>{children}</section>;
}

export function CardTitle({ children, icon, right }: { children: ReactNode; icon?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 text-[15px] font-semibold text-white">
        {icon && <span className="text-brand-300">{icon}</span>}
        {children}
      </h2>
      {right}
    </div>
  );
}

const TONES: Record<string, string> = {
  hard: "bg-hard-500/15 text-hard-300 ring-1 ring-inset ring-hard-400/30",
  soft: "bg-soft-500/15 text-soft-300 ring-1 ring-inset ring-soft-400/30",
  ring: "bg-ring-500/15 text-ring-300 ring-1 ring-inset ring-ring-400/30",
  fair: "bg-fair-500/15 text-fair-300 ring-1 ring-inset ring-fair-400/30",
  brand: "bg-brand-500/15 text-brand-300 ring-1 ring-inset ring-brand-400/30",
  slate: "bg-white/[0.06] text-slate-300 ring-1 ring-inset ring-white/10",
};

export function Badge({ tone = "slate", children, title }: { tone?: keyof typeof TONES | string; children: ReactNode; title?: string }) {
  return (
    <span className={cx("chip", TONES[tone] || TONES.slate)} title={title}>
      {children}
    </span>
  );
}

export function RuleBadge({ rule }: { rule: Rule }) {
  const r = RULES[rule];
  return (
    <Badge tone={r.color} title={r.explain}>
      {r.short}
    </Badge>
  );
}

export function SyntheticBadge({ label = "Synthetic" }: { label?: string }) {
  return (
    <span className="chip bg-ring-500/10 text-ring-300 ring-1 ring-inset ring-ring-400/25" title="Fictional, generated for the demo">
      <FlaskConical size={11} /> {label}
    </span>
  );
}

export function Stat({ label, value, hint, tone = "brand", icon }: { label: string; value: ReactNode; hint?: ReactNode; tone?: "brand" | "hard" | "soft" | "ring" | "fair" | "slate"; icon?: ReactNode }) {
  const color = {
    brand: "text-brand-300", hard: "text-hard-300", soft: "text-soft-300", ring: "text-ring-300", fair: "text-fair-300", slate: "text-slate-200",
  }[tone];
  return (
    <div className="card card-pad">
      <div className="flex items-center justify-between">
        <span className="label">{label}</span>
        {icon && <span className={cx("opacity-80", color)}>{icon}</span>}
      </div>
      <div className={cx("mt-2 text-3xl font-semibold tabular-nums tracking-tight", color)}>{value}</div>
      {hint && <div className="mt-1.5 text-[13px] leading-snug text-slate-400">{hint}</div>}
    </div>
  );
}

export function Callout({ tone = "brand", title, children, icon }: { tone?: "brand" | "soft" | "hard" | "ring" | "fair"; title?: ReactNode; children: ReactNode; icon?: ReactNode }) {
  const styles = {
    brand: "border-brand-400/25 bg-brand-500/[0.07]",
    soft: "border-soft-400/25 bg-soft-500/[0.07]",
    hard: "border-hard-400/25 bg-hard-500/[0.07]",
    ring: "border-ring-400/25 bg-ring-500/[0.07]",
    fair: "border-fair-400/25 bg-fair-500/[0.07]",
  }[tone];
  return (
    <div className={cx("flex gap-3 rounded-xl border px-4 py-3 text-[14px] leading-relaxed", styles)}>
      <span className="mt-0.5 shrink-0 text-slate-300">{icon || <Info size={16} />}</span>
      <div>
        {title && <div className="font-semibold text-white">{title}</div>}
        <div className="text-slate-300">{children}</div>
      </div>
    </div>
  );
}

export function Spinner({ size = 16 }: { size?: number }) {
  return (
    <span
      className="inline-block animate-spin rounded-full border-2 border-white/15 border-t-brand-400"
      style={{ width: size, height: size }}
      aria-label="Loading"
    />
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-dashed border-white/10 px-4 py-8 text-center text-sm text-slate-400">{children}</div>;
}

export function Meter({ value, tone = "brand" }: { value: number; tone?: "brand" | "fair" | "hard" | "soft" }) {
  const color = { brand: "bg-brand-400", fair: "bg-fair-400", hard: "bg-hard-400", soft: "bg-soft-400" }[tone];
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
      <div className={cx("h-full rounded-full", color)} style={{ width: `${Math.max(2, Math.min(100, value * 100))}%` }} />
    </div>
  );
}

export function pct(x: number, digits = 0) {
  return `${(x * 100).toFixed(digits)}%`;
}
