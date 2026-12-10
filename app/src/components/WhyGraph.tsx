import type { ReactNode } from "react";
import { Check, Minus, X } from "lucide-react";
import { cx } from "./ui";

type Mark = "yes" | "no" | "partly";

const ROWS: { need: string; usual: [Mark, string]; chatbot: [Mark, string]; fair: [Mark, string] }[] = [
  {
    need: "Sees ties through shared co-authors",
    usual: ["no", "looks one step away"],
    chatbot: ["no", "has not seen the records"],
    fair: ["yes", "two-hop graph pattern"],
  },
  {
    need: "Finds rings of reviewers favouring each other",
    usual: ["no", "checks pairs, not loops"],
    chatbot: ["no", "has not seen bids or scores"],
    fair: ["yes", "one cycle query"],
  },
  {
    need: "Checks every reviewer against every paper",
    usual: ["partly", "only what was declared"],
    chatbot: ["no", "cannot promise it is complete"],
    fair: ["yes", "all pairs, every rule"],
  },
  {
    need: "Every answer can be checked",
    usual: ["yes", "simple rules"],
    chatbot: ["no", "no sources to verify"],
    fair: ["yes", "path, papers and Cypher for each flag"],
  },
  {
    need: "Confidential reviewing data stays with the chair",
    usual: ["yes", "inside the review system"],
    chatbot: ["no", "you paste it into a third party"],
    fair: ["yes", "the graph runs in your browser"],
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
 * The core argument for judges: the usual conflict check, a general AI chatbot and
 * Fair Reviewer, on the questions a program chair actually has to answer.
 */
export function CompareTable({ compact = false }: { compact?: boolean }) {
  return (
    <div className="overflow-x-auto rounded-xl border">
      <table className={cx("w-full text-sm", compact ? "min-w-[300px]" : "min-w-[640px]")}>
        <thead className="border-b bg-subtle text-left">
          <tr>
            <th className="px-4 py-3 font-medium text-muted-foreground" />
            <th className="px-3 py-3 font-medium">{compact ? "Usual check" : "Usual conflict check"}</th>
            <th className="px-3 py-3 font-medium">{compact ? "AI chatbot" : "General AI chatbot"}</th>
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
  "Conference systems check the conflicts reviewers declare, plus shared email domains. That is one step away from the author, and it trusts people to remember and to be honest.";

/** One worked example: the question, what each approach does with it. */
export function Example({ question, usual, chatbot, fair }: { question: ReactNode; usual: ReactNode; chatbot: ReactNode; fair: ReactNode }) {
  return (
    <div className="rounded-xl border p-5">
      <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">The question</div>
      <div className="mt-1 text-[15px] font-medium">{question}</div>
      <dl className="mt-4 space-y-3 text-[14px] leading-relaxed">
        <div className="flex gap-3">
          <dt className="w-28 shrink-0 text-muted-foreground">Usual check</dt>
          <dd>{usual}</dd>
        </div>
        <div className="flex gap-3">
          <dt className="w-28 shrink-0 text-muted-foreground">AI chatbot</dt>
          <dd>{chatbot}</dd>
        </div>
        <div className="flex gap-3">
          <dt className="w-28 shrink-0 font-medium">Fair Reviewer</dt>
          <dd>{fair}</dd>
        </div>
      </dl>
    </div>
  );
}

/**
 * The two worked examples, on the demo's facts (the ring members are fictional).
 * Numbers match scripts/verify.py and the dashboard.
 */
export function DemoExamples({ roundOneConflicted, roundOneSlots, hiddenSlots, pairs, publications, ringAvg, othersAvg, stacked = false }: {
  roundOneConflicted: number; roundOneSlots: number; hiddenSlots: number; pairs: number; publications: number; ringAvg: number; othersAvg: number; stacked?: boolean;
}) {
  return (
    <div className={cx("grid gap-4", !stacked && "lg:grid-cols-2")}>
      <Example
        question="Can Rowan Vale review Imara Castell's paper?"
        usual="Yes. They never wrote together, work at different institutions and declared nothing, so every direct check passes."
        chatbot="It cannot know. It has never seen this committee's bids, scores or publication records, so it can only guess or give general advice."
        fair={
          <>
            <span className="font-medium">No.</span> Both wrote with Harlan Moss and Wren Adair (a hidden tie), and they are two of four reviewers who scored each other's papers{" "}
            {ringAvg.toFixed(1)} while everyone else gave {othersAvg.toFixed(1)}. Each fact opens its path, the papers and the Cypher.
          </>
        }
      />
      <Example
        question="Which first-round assignments have a conflict that nobody declared?"
        usual="None. It only knows the conflicts people declared, and the first round already excluded those."
        chatbot={`It would have to read ${publications.toLocaleString("en-US")} publications and check ${pairs.toLocaleString("en-US")} reviewer-paper pairs. It cannot show that it checked them all, and its answer may change between runs.`}
        fair={
          <>
            <span className="font-medium">
              {roundOneConflicted} of {roundOneSlots}
            </span>{" "}
            slots have a blocking conflict, plus {hiddenSlots} hidden ties: five Cypher rules over every pair, in your browser, with the same answer every time. Then it reassigns all
            of them with no conflicts.
          </>
        }
      />
    </div>
  );
}
