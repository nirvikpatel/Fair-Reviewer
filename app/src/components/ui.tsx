/**
 * Small component set in the style of shadcn/ui (neutral theme): plain surfaces,
 * 1px borders, one strong primary, color only where it carries meaning.
 */
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { ChevronRight, Info } from "lucide-react";
import type { Rule } from "../graph/model";
import { RULES } from "../graph/model";

export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

type Variant = "primary" | "outline" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-primary text-primary-foreground hover:bg-primary/90 shadow-xs",
  outline: "border bg-background hover:bg-accent text-foreground shadow-xs",
  ghost: "hover:bg-accent text-foreground",
  danger: "bg-conflict text-white hover:bg-conflict/90 shadow-xs",
};
const SIZES: Record<Size, string> = {
  sm: "h-8 px-3 text-[13px] gap-1.5",
  md: "h-9 px-4 text-sm gap-2",
  lg: "h-11 px-5 text-[15px] gap-2",
};

export function buttonClass(variant: Variant = "outline", size: Size = "md", extra?: string) {
  return cx(
    "inline-flex shrink-0 items-center justify-center rounded-md font-medium whitespace-nowrap transition-colors disabled:pointer-events-none disabled:opacity-50 [&_svg]:shrink-0",
    VARIANTS[variant],
    SIZES[size],
    extra,
  );
}

export function Button({ variant = "outline", size = "md", className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }) {
  return <button className={buttonClass(variant, size, className)} {...props} />;
}

export function LinkButton({ href, variant = "outline", size = "md", className, children }: { href: string; variant?: Variant; size?: Size; className?: string; children: ReactNode }) {
  return (
    <a href={href} className={buttonClass(variant, size, className)}>
      {children}
    </a>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cx("rounded-xl border bg-card", className)}>{children}</section>;
}

export function CardHeader({ title, description, action }: { title: ReactNode; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 px-5 pt-5">
      <div className="min-w-0">
        <h2 className="text-[15px] font-semibold tracking-tight">{title}</h2>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function CardBody({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("p-5", className)}>{children}</div>;
}

export function PageHeader({ title, description, actions }: { title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-2xl">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

type Tone = "neutral" | "conflict" | "tie" | "loop" | "clean" | "outline";
const TONES: Record<Tone, string> = {
  neutral: "bg-secondary text-secondary-foreground",
  conflict: "bg-conflict-soft text-conflict",
  tie: "bg-tie-soft text-tie",
  loop: "bg-loop-soft text-loop",
  clean: "bg-clean-soft text-clean",
  outline: "border text-muted-foreground",
};

export function Badge({ tone = "neutral", children, title, className }: { tone?: Tone; children: ReactNode; title?: string; className?: string }) {
  return (
    <span title={title} className={cx("inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium whitespace-nowrap", TONES[tone], className)}>
      {children}
    </span>
  );
}

export function ruleTone(rule: Rule): Tone {
  if (rule === "RING") return "loop";
  return RULES[rule].severity === "hard" ? "conflict" : "tie";
}

export function RuleBadge({ rule }: { rule: Rule }) {
  return (
    <Badge tone={ruleTone(rule)} title={RULES[rule].explain}>
      {RULES[rule].short}
    </Badge>
  );
}

export function SyntheticBadge({ label = "Fictional" }: { label?: string }) {
  return (
    <Badge tone="outline" title="Generated for the demo; not a real person or paper">
      {label}
    </Badge>
  );
}

export function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: "conflict" | "tie" | "loop" | "clean" }) {
  const color = tone ? { conflict: "text-conflict", tie: "text-tie", loop: "text-loop", clean: "text-clean" }[tone] : "";
  return (
    <div className="rounded-xl border bg-card p-5">
      <div className="text-sm text-muted-foreground">{label}</div>
      <div className={cx("mt-1 text-3xl font-semibold tracking-tight tabular-nums", color)}>{value}</div>
      {hint && <div className="mt-1 text-[13px] text-muted-foreground">{hint}</div>}
    </div>
  );
}

export function Note({ children, icon, className }: { children: ReactNode; icon?: ReactNode; className?: string }) {
  return (
    <div className={cx("flex gap-2.5 rounded-lg border bg-subtle px-3.5 py-3 text-[13.5px] leading-relaxed text-muted-foreground", className)}>
      <span className="mt-0.5 shrink-0">{icon || <Info size={15} />}</span>
      <div>{children}</div>
    </div>
  );
}

export function Spinner({ size = 16, className }: { size?: number; className?: string }) {
  return (
    <span
      className={cx("inline-block animate-spin rounded-full border-2 border-border border-t-foreground", className)}
      style={{ width: size, height: size }}
      aria-label="Loading"
    />
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-lg border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">{children}</div>;
}

export function Segmented<T extends string>({ value, options, onChange, nowrap }: {
  value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void; nowrap?: boolean;
}) {
  return (
    <div className={cx("inline-flex rounded-lg bg-muted p-1", nowrap ? "flex-nowrap" : "flex-wrap")} role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            "whitespace-nowrap rounded-md px-3 py-1 text-[13px] font-medium transition-colors",
            value === o.value ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Disclosure({ summary, children, defaultOpen }: { summary: ReactNode; children: ReactNode; defaultOpen?: boolean }) {
  return (
    <details className="group rounded-lg border" open={defaultOpen}>
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3.5 py-2.5 text-[13.5px] font-medium select-none [&::-webkit-details-marker]:hidden">
        <ChevronRight size={14} className="text-muted-foreground transition-transform group-open:rotate-90" />
        {summary}
      </summary>
      <div className="border-t px-3.5 py-3">{children}</div>
    </details>
  );
}

export function Meter({ value, tone = "clean" }: { value: number; tone?: "clean" | "conflict" | "neutral" }) {
  const color = { clean: "bg-clean", conflict: "bg-conflict", neutral: "bg-foreground" }[tone];
  return (
    <div className="h-1 w-full overflow-hidden rounded-full bg-muted">
      <div className={cx("h-full rounded-full", color)} style={{ width: `${Math.max(3, Math.min(100, value * 100))}%` }} />
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded border bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">{children}</kbd>;
}
