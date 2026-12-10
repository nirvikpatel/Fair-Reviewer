import type { ReactNode } from "react";
import { Check, Minus, X } from "lucide-react";
import { cx } from "./ui";

type Mark = "yes" | "no" | "partly";

const ROWS: { need: string; usual: [Mark, string]; chatbot: [Mark, string]; fair: [Mark, string] }[] = [
  {
    need: "Finds links through shared co-authors",
    usual: ["no", "only checks direct links"],
    chatbot: ["partly", "misses many in big data, and can link the wrong people"],
    fair: ["yes", "follows chains of people"],
  },
  {
    need: "Finds groups who score each other up",
    usual: ["no", "checks pairs, not loops"],
    chatbot: ["partly", "only if it traces every loop correctly by reading tables"],
    fair: ["yes", "one cycle query"],
  },
  {
    need: "Checks every reviewer against every paper",
    usual: ["partly", "only what people reported"],
    chatbot: ["no", "up to 8 minutes and $2.50 for one reviewer"],
    fair: ["yes", "all pairs, in seconds"],
  },
  {
    need: "Same answer every time, with proof",
    usual: ["yes", "simple rules"],
    chatbot: ["no", "answers changed between runs, and there is no proof"],
    fair: ["yes", "the chain of people and papers behind each warning"],
  },
  {
    need: "Confidential reviewing data stays private",
    usual: ["yes", "inside the review system"],
    chatbot: ["no", "all of it goes to the AI provider"],
    fair: ["yes", "everything runs in your browser"],
  },
];

function Cell({ mark, text, compact }: { mark: Mark; text: string; compact?: boolean }) {
  const icon = { yes: <Check size={14} />, no: <X size={14} />, partly: <Minus size={14} /> }[mark];
  const tone = { yes: "bg-clean-soft text-clean", no: "bg-conflict-soft text-conflict", partly: "bg-tie-soft text-tie" }[mark];
  return (
    <span className="flex items-start gap-2">
      <span className={cx("mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full", tone)} aria-label={mark}>{icon}</span>
      {!compact && <span className="text-[13px] leading-snug text-muted-foreground">{text}</span>}
    </span>
  );
}

/**
 * The core argument for judges: the usual conflict check, an AI model given all the data, and
 * Fair Reviewer, on the questions a program chair actually has to answer. The AI column comes
 * from a real test on 10 Dec 2026 (six models, the same question and rules, scored against the graph).
 */
export function CompareTable({ compact = false }: { compact?: boolean }) {
  return (
    <div className="overflow-x-auto rounded-xl border">
      <table className={cx("w-full text-sm", compact ? "min-w-[300px]" : "min-w-[640px]")}>
        <thead className="border-b bg-subtle text-left">
          <tr>
            <th className="px-4 py-3 font-medium text-muted-foreground" />
            <th className="px-3 py-3 font-medium">{compact ? "Usual check" : "Usual conflict check"}</th>
            <th className="px-3 py-3 font-medium">{compact ? "AI + pasted data" : "AI with the data pasted in"}</th>
            <th className="px-3 py-3 font-semibold">Fair Reviewer</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {ROWS.map((r) => (
            <tr key={r.need}>
              <td className={cx("px-4 py-3 align-top", compact ? "text-[13px]" : "font-medium")}>{r.need}</td>
              <td className="px-3 py-3 align-top"><Cell mark={r.usual[0]} text={r.usual[1]} compact={compact} /></td>
              <td className="px-3 py-3 align-top"><Cell mark={r.chatbot[0]} text={r.chatbot[1]} compact={compact} /></td>
              <td className="px-3 py-3 align-top"><Cell mark={r.fair[0]} text={r.fair[1]} compact={compact} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export const USUAL_CHECK =
  "Conference systems check the conflicts reviewers report, plus shared email domains. That only covers direct links, and it trusts people to remember and to be honest.";

/** One worked example: the question, what each approach does with it. */
export function Example({ question, usual, chatbot, fair }: { question: ReactNode; usual: ReactNode; chatbot: ReactNode; fair: ReactNode }) {
  return (
    <div className="rounded-xl border p-5">
      <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">The question</div>
      <div className="mt-1 text-[15px] font-medium">{question}</div>
      <dl className="mt-4 space-y-3 text-[14px] leading-relaxed">
        <div className="flex gap-3">
          <dt className="w-32 shrink-0 text-muted-foreground">Usual check</dt>
          <dd>{usual}</dd>
        </div>
        <div className="flex gap-3">
          <dt className="w-32 shrink-0 text-muted-foreground">AI, data pasted in</dt>
          <dd>{chatbot}</dd>
        </div>
        <div className="flex gap-3">
          <dt className="w-32 shrink-0 font-medium">Fair Reviewer</dt>
          <dd>{fair}</dd>
        </div>
      </dl>
    </div>
  );
}

/**
 * Two worked examples from the demo conference (real publication records). The AI answers are from
 * a real test on 10 Dec 2026: the same rules and question, with the data pasted in, scored against
 * the graph's answer. The graph's answers match scripts/verify.py and the dashboard.
 */
export function DemoExamples({ stacked = false }: { stacked?: boolean }) {
  return (
    <div className={cx("grid gap-4", !stacked && "lg:grid-cols-2")}>
      <Example
        question="Which of the 36 papers can Chuan De Zhou review?"
        usual="34. It only skips the 2 papers by authors he reported, and misses the other 14 conflicts."
        chatbot="Smaller models said 31 or 26 and missed up to 12 conflicts; one said he wrote a paper he did not. The newest models got it right, after up to 8 minutes and $2.50."
        fair={
          <>
            <span className="font-medium">20, in about 9 seconds.</span> Each of the 16 blocked papers comes with its reason (co-author, same institution or a hidden link) and
            the proof.
          </>
        }
      />
      <Example
        question="Which reviewers have a hidden link to an author of S-05?"
        usual="None. Nobody reported a conflict with these authors, and the two reviewers below never wrote a paper with them."
        chatbot="A smaller model said none, and claimed one of the authors had no co-authors at all. The data it was given listed 9 co-authorships for that author."
        fair={
          <>
            <span className="font-medium">Two: Jian Tang and Jiawei Han.</span> Each shares at least 2 co-authors with author Yao Ge, so Fair Reviewer keeps both off S-05
            and shows the path between them.
          </>
        }
      />
    </div>
  );
}
