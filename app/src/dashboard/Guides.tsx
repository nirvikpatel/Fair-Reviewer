import type { ReactNode } from "react";
import { Download, FileSpreadsheet, LockKeyhole, Play, Sparkles } from "lucide-react";
import { Modal } from "../components/Modal";
import { Button } from "../components/ui";
import { FACTS } from "../content/facts";

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border font-mono text-xs text-muted-foreground">{n}</span>
      <span className="text-[14.5px] leading-relaxed">
        <span className="font-medium">{title}</span> <span className="text-muted-foreground">{children}</span>
      </span>
    </li>
  );
}

function Box({ title, tone, children }: { title: string; tone: "real" | "sim"; children: ReactNode }) {
  return (
    <div className="rounded-xl border p-4">
      <div className="flex items-center gap-2 text-sm font-medium">
        <span className={tone === "real" ? "h-2 w-2 rounded-full bg-clean" : "h-2 w-2 rounded-full border border-dashed border-muted-foreground"} />
        {title}
      </div>
      <ul className="mt-2 space-y-1.5 text-[13.5px] leading-relaxed text-muted-foreground">{children}</ul>
    </div>
  );
}

/** Shown the first time someone opens the dashboard, and from the Guide button. */
export function DemoGuide({ open, onClose, onUseOwn }: { open: boolean; onClose: () => void; onUseOwn: () => void }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      labelledBy="demo-guide-title"
      title="You're exploring the demo"
      footer={
        <>
          <Button onClick={onUseOwn}>Use my own data</Button>
          <Button variant="primary" data-autofocus onClick={onClose}>Start exploring</Button>
        </>
      }
    >
      <p className="text-[15px] leading-relaxed text-muted-foreground">
        Fair Reviewer is for <span className="font-medium text-foreground">academic peer review</span>: conferences, journals and grant panels.{" "}
        <span className="font-medium text-foreground">GraphLearn 2027</span> is a made-up academic conference built on real research records, so you can try every feature without
        uploading anything.
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Box title="Real, from OpenAlex" tone="real">
          <li>{FACTS.publications.toLocaleString("en-US")} publications by {FACTS.researchers.toLocaleString("en-US")} researchers in graph neural networks</li>
          <li>32 real 2025 papers stand in as submissions</li>
          <li>72 real researchers form the committee</li>
          <li>Their co-authors and institutions</li>
        </Box>
        <Box title="Simulated for the demo" tone="sim">
          <li>Bids (which papers reviewers asked for), the first assignment and its review scores</li>
          <li>The lists of conflicts reviewers reported</li>
          <li>A planted ring of 4 fictional reviewers, marked "Fictional"</li>
        </Box>
      </div>
      <h3 className="mt-5 text-sm font-semibold">How to use it</h3>
      <ol className="mt-2 space-y-2.5">
        <Step n={1} title="Overview.">What needs your attention, with the numbers that matter.</Step>
        <Step n={2} title="Ring alert.">Four reviewers who favoured each other in a loop, and why the usual checks miss them.</Step>
        <Step n={3} title="Conflicts.">Open any row to see the path in the graph, the publications behind it and the Cypher that found it.</Step>
        <Step n={4} title="Assignment.">Compare expertise matching alone with Fair Reviewer's conflict-free proposal.</Step>
        <Step n={5} title="Ask the graph.">Ask in plain English. Every cited fact is re-checked against the graph.</Step>
        <Step n={6} title="Audit log.">Approvals, flags and AI answers, saved in the graph and linked to the people and papers they concern.</Step>
      </ol>
      <p className="mt-5 rounded-lg bg-subtle px-3.5 py-3 text-[13.5px] leading-relaxed text-muted-foreground">
        Have a real committee? Switch to <span className="font-medium text-foreground">Your committee</span> at the top of the dashboard at any time.
      </p>
    </Modal>
  );
}

/** Shown the first time someone switches to their own data, and from the Guide button there. */
export function OwnGuide({ open, onClose, onSample }: { open: boolean; onClose: () => void; onSample?: () => void }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      labelledBy="own-guide-title"
      title="Check your own committee"
      footer={
        <>
          {onSample && (
            <Button onClick={onSample}>
              <Play size={14} /> Try the sample files
            </Button>
          )}
          <Button variant="primary" data-autofocus onClick={onClose}>Got it</Button>
        </>
      }
    >
      <p className="text-[15px] leading-relaxed text-muted-foreground">
        For a <span className="font-medium text-foreground">conference, journal or grant panel</span> whose reviewers and authors are researchers. You bring two spreadsheets; Fair
        Reviewer finds everyone's publications on OpenAlex and builds the graph in this tab.
      </p>
      <p className="mt-2 text-[13.5px] leading-relaxed text-muted-foreground">
        It finds conflicts from who published with whom, so it does not suit panels whose members do not publish research, such as hiring or pitch competitions.
      </p>
      <ol className="mt-4 space-y-3">
        <Step n={1} title="Prepare papers.csv.">
          One row per paper: <code className="font-mono text-[12.5px] text-foreground">paper_id, title, abstract, author_ids</code>. Author ids are ORCID iDs or OpenAlex author ids, separated by ";".
        </Step>
        <Step n={2} title="Prepare reviewers.csv.">
          One row per reviewer: <code className="font-mono text-[12.5px] text-foreground">reviewer_id, name, declared_conflicts</code>. The last column is optional.
        </Step>
        <Step n={3} title="Optional: pairs.csv.">
          What you already know per reviewer and paper: <code className="font-mono text-[12.5px] text-foreground">bid, assigned, score, affinity</code>. It adds the comparison with your current assignment and the ring check.
        </Step>
        <Step n={4} title="Add the files on this page and click Build the graph.">
          A few seconds for a small committee, up to a minute for a large one. Then use the dashboard exactly as in the demo, and export the results as CSV.
        </Step>
      </ol>
      <div className="mt-4 grid gap-2 text-[13px] sm:grid-cols-3">
        <div className="flex items-start gap-2 rounded-lg border p-3 text-muted-foreground"><Download size={14} className="mt-0.5 shrink-0" /> Templates and sample files are on this page.</div>
        <div className="flex items-start gap-2 rounded-lg border p-3 text-muted-foreground"><FileSpreadsheet size={14} className="mt-0.5 shrink-0" /> Excel or Google Sheets: save as CSV.</div>
        <div className="flex items-start gap-2 rounded-lg border p-3 text-muted-foreground"><Sparkles size={14} className="mt-0.5 shrink-0" /> Up to 400 people, or 1,500 with a free OpenAlex key.</div>
      </div>
      <div className="mt-4 flex gap-2.5 rounded-lg bg-subtle px-3.5 py-3 text-[13.5px] leading-relaxed text-muted-foreground">
        <LockKeyhole size={15} className="mt-0.5 shrink-0 text-foreground" />
        <span>
          <span className="font-medium text-foreground">Your files never leave this browser.</span> Only ORCID iDs and OpenAlex ids are sent to OpenAlex, a public database. The graph is kept in this
          browser only, and "Remove my data" deletes it. If you use Ask the graph, your question and the facts it looks up are sent to Cloudflare Workers AI and not stored, or to your own AI provider if you add a key in Settings.
        </span>
      </div>
    </Modal>
  );
}
