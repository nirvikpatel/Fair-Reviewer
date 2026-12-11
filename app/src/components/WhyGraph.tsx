import type { ReactNode } from "react";
import { Check, Minus, X } from "lucide-react";
import { cx } from "./ui";

type Mark = "yes" | "no" | "partly";

const ROWS: { need: string; usual: [Mark, string]; chatbot: [Mark, string]; fair: [Mark, string] }[] = [
  {
    need: "Checks the conflicts reviewers report",
    usual: ["yes", "its main input"],
    chatbot: ["partly", "only if the lists are pasted in"],
    fair: ["yes", "one of five rules"],
  },
  {
    need: "Follows links through shared co-authors",
    usual: ["no", "direct links only"],
    chatbot: ["partly", "in our test it missed many and linked the wrong people"],
    fair: ["yes", "follows chains of co-authors"],
  },
  {
    need: "Finds reviewers who score each other up in a loop",
    usual: ["no", "checks pairs, not loops"],
    chatbot: ["partly", "only if it traces every loop by reading tables"],
    fair: ["yes", "one cycle query"],
  },
  {
    need: "Checks every reviewer against every paper",
    usual: ["partly", "only what people reported"],
    chatbot: ["no", "up to 8 minutes and $2.51 for one reviewer in our test"],
    fair: ["yes", "all pairs, in seconds"],
  },
  {
    need: "Same answer every time, with the evidence",
    usual: ["yes", "simple rules, no evidence shown"],
    chatbot: ["no", "answers changed between runs"],
    fair: ["yes", "the people and papers behind each warning"],
  },
  {
    need: "Committee data stays in your browser",
    usual: ["yes", "inside the review system"],
    chatbot: ["no", "every record goes to the AI provider"],
    fair: ["yes", "the graph runs in your browser"],
  },
];

function Cell({ mark, text, compact }: { mark: Mark; text: string; compact?: boolean }) {
  const icon = { yes: <Check size={14} />, no: <X size={14} />, partly: <Minus size={14} /> }[mark];
  const tone = { yes: "bg-clean-soft text-clean", no: "bg-conflict-soft text-conflict", partly: "bg-tie-soft text-tie" }[mark];
  return (
    <span className="flex items-start gap-2">
      <span className={cx("mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full", tone)} aria-label={mark}>{icon}</span>
      {!compact && <span className="text-[14px] leading-snug text-foreground/75">{text}</span>}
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
      <table className={cx("w-full text-sm", compact ? "min-w-[300px]" : "min-w-[720px] table-fixed")}>
        {!compact && (
          <colgroup>
            <col className="w-[28%]" />
            <col className="w-[22%]" />
            <col className="w-[26%]" />
            <col className="w-[24%]" />
          </colgroup>
        )}
        <thead className="border-b bg-subtle text-left">
          <tr>
            <th className="px-4 py-3 text-[13px] font-medium text-muted-foreground">{compact ? "" : "What a chair needs"}</th>
            <th className="px-4 py-3 font-medium">{compact ? "Usual check" : <>The usual check<span className="block text-[12.5px] font-normal text-muted-foreground">reported conflicts and email domains</span></>}</th>
            <th className="px-4 py-3 font-medium">{compact ? "AI + pasted data" : <>An AI given the data<span className="block text-[12.5px] font-normal text-muted-foreground">our test, 10 Dec 2026</span></>}</th>
            <th className="border-l bg-clean-soft/60 px-4 py-3 font-semibold">Fair Reviewer{!compact && <span className="block text-[12.5px] font-normal text-muted-foreground">graph queries on Relate</span>}</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {ROWS.map((r) => (
            <tr key={r.need}>
              <td className={cx("px-4 py-3.5 align-top", compact ? "text-[13px]" : "text-[14.5px] font-medium leading-snug")}>{r.need}</td>
              <td className="px-4 py-3.5 align-top"><Cell mark={r.usual[0]} text={r.usual[1]} compact={compact} /></td>
              <td className="px-4 py-3.5 align-top"><Cell mark={r.chatbot[0]} text={r.chatbot[1]} compact={compact} /></td>
              <td className="border-l bg-clean-soft/40 px-4 py-3.5 align-top"><Cell mark={r.fair[0]} text={r.fair[1]} compact={compact} /></td>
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
        chatbot="Smaller models said 31 or 26 and missed up to 12 conflicts; one said he wrote a paper he did not. The newest models got it right, after up to 8 minutes and $2.51."
        fair={
          <>
            <span className="font-medium">20, in seconds.</span> Each of the 16 blocked papers comes with its reason (co-author, same institution or a hidden link) and
            the evidence.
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
