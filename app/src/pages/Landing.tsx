import { useEffect, type ReactNode } from "react";
import { ArrowRight, Bot, Check, ClipboardCheck, Database, FileText, FlaskConical, Gavel, Network, ShieldCheck, Upload, Users } from "lucide-react";
import { SiteFooter, SiteHeader } from "../components/SiteChrome";
import { HeroStory } from "../components/landing/HeroStory";
import { RingLoop } from "../components/landing/RingLoop";
import { CountUp, Reveal } from "../components/motion";
import { Code } from "../components/Code";
import { Disclosure, LinkButton, cx } from "../components/ui";
import { CompareTable, DemoExamples } from "../components/WhyGraph";
import { prefetchDashboard } from "../lib/prefetch";
import { FACTS, LINKS } from "../content/facts";
import { retainedShare } from "../lib/numbers";

const RING_QUERY = `// A collusion ring: favours that close into a loop.
MATCH p = (a:Reviewer)-[:FAVORED]->{2,6}(a)
RETURN [n IN nodes(p) | n.name] AS ring`;

const RETAINED = retainedShare(FACTS.roundOneAffinity, FACTS.fairAffinity);

function Section({ id, eyebrow, title, intro, children, className }: {
  id?: string; eyebrow?: string; title: string; intro?: ReactNode; children: ReactNode; className?: string;
}) {
  return (
    <section id={id} className={`scroll-mt-20 py-20 md:py-24 ${className || ""}`}>
      <div className="container-page">
        <Reveal className="max-w-2xl">
          {eyebrow && <div className="mb-3 font-mono text-xs uppercase tracking-wider text-muted-foreground">{eyebrow}</div>}
          <h2 className="text-3xl font-semibold tracking-tight md:text-4xl">{title}</h2>
          {intro && <p className="mt-4 text-[17px] leading-relaxed text-muted-foreground">{intro}</p>}
        </Reveal>
        <div className="mt-10">{children}</div>
      </div>
    </section>
  );
}

/** "27 → 0" with a drawn arrow. */
function FromTo({ from, to, toClass }: { from: ReactNode; to: ReactNode; toClass?: string }) {
  return (
    <span className="inline-flex items-baseline gap-2.5">
      <span className="text-muted-foreground">{from}</span>
      <ArrowRight size={22} className="self-center text-muted-foreground" aria-label="to" />
      <span className={toClass}>{to}</span>
    </span>
  );
}

/** One row of reviewer slots as a bar: the conflicted share in red. */
function SlotBar({ label, bad, total }: { label: string; bad: number; total: number }) {
  return (
    <div>
      <div className="flex justify-between text-[13px] text-muted-foreground">
        <span>{label}</span>
        <span className="tabular-nums">{bad} of {total} slots conflicted</span>
      </div>
      <div className="mt-1.5 flex h-2.5 overflow-hidden rounded-full bg-clean/70">
        <span className="h-full bg-conflict" style={{ width: `${(bad / total) * 100}%` }} />
      </div>
    </div>
  );
}

function ArchBox({ title, text, className }: { title: string; text?: string; className?: string }) {
  return (
    <div className={cx("rounded-lg border bg-background px-4 py-3.5", className)}>
      <div className="text-[15px] font-semibold">{title}</div>
      {text && <div className="mt-0.5 text-[14px] leading-snug text-foreground/70">{text}</div>}
    </div>
  );
}

export default function Landing() {
  // Fetch the dashboard's files at low priority only when a visitor points at a dashboard link.
  // Nothing downloads in the background otherwise, so a slow connection only carries this page.
  useEffect(() => {
    const onIntent = (e: Event) => {
      if ((e.target as HTMLElement | null)?.closest?.('a[href^="/app"]')) prefetchDashboard();
    };
    document.addEventListener("pointerover", onIntent);
    document.addEventListener("focusin", onIntent);
    return () => {
      document.removeEventListener("pointerover", onIntent);
      document.removeEventListener("focusin", onIntent);
    };
  }, []);

  return (
    <div className="min-h-screen">
      <SiteHeader />

      {/* Hero: what it does, then the numbers that prove it */}
      <section className="relative overflow-hidden border-b">
        <div className="grid-bg pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]" />
        <div className="container-page relative grid items-center gap-10 pb-10 pt-14 md:pt-16 lg:grid-cols-[1.3fr_1fr] [&>*]:min-w-0">
          <div>
            <Reveal>
              <div className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 rounded-full border bg-background px-3 py-1 text-xs text-muted-foreground">
                <span className="h-1.5 w-1.5 rounded-full bg-clean" />
                <span className="font-medium text-foreground">For academic peer review</span>
                <span aria-hidden="true">·</span>
                <a href={LINKS.relate} target="_blank" rel="noreferrer" className="hover:text-foreground">Built on Relate by Neo4j</a>
              </div>
            </Reveal>
            <Reveal delay={0.05}>
              <h1 className="mt-5 text-[2.4rem] font-semibold leading-[1.08] tracking-tighter sm:text-[2.6rem] lg:text-[2.35rem] xl:text-[2.6rem]">
                <span className="lg:whitespace-nowrap">Uncover hidden conflicts.</span>
                <br />
                <span className="lg:whitespace-nowrap">Make peer review fairer.</span>
              </h1>
            </Reveal>
            <Reveal delay={0.1}>
              <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted-foreground">
                Find the conflicts nobody reported and reviewers who score each other up, then assign the right reviewers, with the evidence behind every finding.
              </p>
            </Reveal>
            <Reveal delay={0.15}>
              <div className="mt-8 flex flex-wrap gap-3">
                <LinkButton href="/app" variant="primary" size="lg">
                  Explore the live demo <ArrowRight size={16} />
                </LinkButton>
                <LinkButton href="/app/setup" variant="outline" size="lg">
                  Check your own committee
                </LinkButton>
              </div>
              <p className="mt-4 text-sm text-muted-foreground">
                No sign-up · the graph runs in your browser ·{" "}
                <a href="/#primer" className="whitespace-nowrap font-medium text-foreground underline-offset-4 hover:underline">What is peer review?</a>
                {" · "}
                <a href="/judges" className="whitespace-nowrap font-medium text-foreground underline-offset-4 hover:underline">Brief for judges</a>
              </p>
            </Reveal>
          </div>
          <div className="rounded-2xl border bg-background/70 p-4 shadow-sm backdrop-blur">
            <HeroStory />
          </div>
        </div>
        <div className="container-page relative pb-14">
          <Reveal className="rounded-2xl border bg-background/80 backdrop-blur">
            <div className="grid divide-y md:grid-cols-3 md:divide-x md:divide-y-0">
              {[
                { value: <span className="text-conflict">{FACTS.undeclaredCoauthor}</span>, label: "co-author conflicts nobody reported" },
                { value: <FromTo from={FACTS.roundOneConflicted} to={0} toClass="text-clean" />, label: `conflicted reviewer slots, before and after Fair Reviewer reassigns (of ${FACTS.roundOneSlots})` },
                { value: <span className="text-loop">{FACTS.ringAvg} <span className="text-muted-foreground">vs</span> {FACTS.othersAvg.toFixed(1)}</span>, label: "scores inside a suspected review ring vs. from everyone else" },
              ].map((x) => (
                <div key={x.label} className="p-6">
                  <div className="text-4xl font-semibold tracking-tight tabular-nums md:text-5xl">{x.value}</div>
                  <div className="mt-2 text-[14.5px] text-muted-foreground">{x.label}</div>
                </div>
              ))}
            </div>
            <p className="border-t px-6 py-3 text-[13px] text-muted-foreground">
              Demo results: real publication records from OpenAlex, with simulated bids, scores and reported conflicts. A conflict is a relationship, not misconduct.
            </p>
          </Reveal>
        </div>
      </section>

      {/* The ring: the pattern only a graph sees */}
      <section id="ring" className="scroll-mt-20 py-20 md:py-24">
        <div className="container-page grid items-center gap-12 lg:grid-cols-[1fr_1.1fr] [&>*]:min-w-0">
          <Reveal>
            <div className="mb-3 font-mono text-xs uppercase tracking-wider text-muted-foreground">The pattern only a graph can see</div>
            <h2 className="text-3xl font-semibold tracking-tight md:text-4xl">Four reviewers. No shared papers. One loop.</h2>
            <p className="mt-5 text-[17px] leading-relaxed text-muted-foreground">
              They work at four universities and never wrote a paper together, so every usual check passes. But each asked to review the next one's paper and scored it 9 or
              10, all the way around. One graph query that follows the links back to the start finds the loop.
            </p>
            <div className="mt-6 space-y-3">
              <Code code={RING_QUERY} caption="queries/rings.cypher" />
              <p className="text-sm text-muted-foreground">
                The ring in the demo is four fictional people, planted to show the pattern. A ring alert is a suspicious pattern for a human to look at, not proof.
              </p>
            </div>
            <div className="mt-6">
              <LinkButton href="/app/ring" variant="outline">See the ring alert <ArrowRight size={15} /></LinkButton>
            </div>
          </Reveal>
          <Reveal delay={0.1} className="flex justify-center">
            <RingLoop />
          </Reveal>
        </div>
      </section>

      {/* Results */}
      <Section
        id="results"
        eyebrow="Results on the demo conference"
        title="Remove assignment conflicts without losing expertise."
        className="border-t bg-subtle"
      >
        <div className="grid gap-6 md:grid-cols-3">
          <Reveal className="rounded-xl border bg-background p-6">
            <div className="text-sm text-muted-foreground">Conflicted reviewer slots</div>
            <div className="mt-3 text-5xl font-semibold tracking-tight tabular-nums">
              <FromTo from={FACTS.roundOneConflicted} to={<CountUp from={FACTS.roundOneConflicted} to={0} />} toClass="text-clean" />
            </div>
            <div className="mt-2 text-sm text-muted-foreground">of {FACTS.roundOneSlots}, compared with assigning the usual way</div>
          </Reveal>
          <Reveal className="rounded-xl border bg-background p-6">
            <div className="text-sm text-muted-foreground">Ring members reviewing each other</div>
            <div className="mt-3 text-5xl font-semibold tracking-tight tabular-nums">
              <FromTo from={FACTS.roundOneRing} to={<CountUp from={FACTS.roundOneRing} to={0} />} toClass="text-clean" />
            </div>
            <div className="mt-2 text-sm text-muted-foreground">reviewer slots: the loop is broken</div>
          </Reveal>
          <Reveal className="rounded-xl border bg-background p-6">
            <div className="text-sm text-muted-foreground">Expertise retained</div>
            <div className="mt-3 text-5xl font-semibold tracking-tight tabular-nums">{RETAINED}</div>
            <div className="mt-2 text-sm text-muted-foreground">
              average expertise match {FACTS.roundOneAffinity.toFixed(3)}, now {FACTS.fairAffinity.toFixed(3)} (0 to 1)
            </div>
          </Reveal>
        </div>
        <Reveal className="mt-6 space-y-4 rounded-xl border bg-background p-6">
          <SlotBar label="Assigned the usual way: by topic, skipping only reported conflicts" bad={FACTS.roundOneConflicted} total={FACTS.roundOneSlots} />
          <SlotBar label="Proposed by Fair Reviewer: every rule and the ring check" bad={0} total={FACTS.roundOneSlots} />
          <p className="text-[13px] text-muted-foreground">
            The same {FACTS.submissions} papers and {FACTS.reviewers} reviewers. A slot is left open rather than given to a reviewer with a conflict. Reproduce the numbers with{" "}
            <code className="font-mono text-foreground">python scripts/verify.py</code>.
          </p>
        </Reveal>
      </Section>

      {/* What peer review is, for visitors new to academic publishing */}
      <section id="primer" className="scroll-mt-20 border-t py-16 md:py-20">
        <div className="container-page">
          <Reveal className="max-w-2xl">
            <div className="mb-2 font-mono text-xs uppercase tracking-wider text-muted-foreground">The basics</div>
            <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">What is peer review?</h2>
            <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">Before research is published, other experts in the field read it and judge it.</p>
          </Reveal>
          <Reveal className="mt-8 rounded-xl border">
            <ol className="grid divide-y sm:grid-cols-4 sm:divide-x sm:divide-y-0">
              {[
                { icon: <FileText size={18} />, title: "Submit", text: "Researchers send papers to a conference or journal." },
                { icon: <Users size={18} />, title: "Assign", text: "Organisers pick reviewers, usually three per paper." },
                { icon: <ClipboardCheck size={18} />, title: "Review", text: "Reviewers read each paper and score it." },
                { icon: <Gavel size={18} />, title: "Decide", text: "Papers are accepted or rejected." },
              ].map((x) => (
                <li key={x.title} className="p-5">
                  <span className="text-muted-foreground">{x.icon}</span>
                  <div className="mt-3 font-semibold">{x.title}</div>
                  <div className="mt-1 text-[14px] leading-relaxed text-muted-foreground">{x.text}</div>
                </li>
              ))}
            </ol>
            <p className="border-t px-5 py-4 text-[15px] font-medium text-conflict">
              But what if a reviewer has a hidden conflict of interest, such as a close collaborator of the author? Most checks only see the conflicts reviewers report
              themselves.
            </p>
          </Reveal>
          <p className="mt-4 text-[14px] leading-relaxed text-muted-foreground">
            A <span className="font-medium text-foreground">co-author</span> is someone you wrote a paper with. A{" "}
            <span className="font-medium text-foreground">collusion ring</span> is a group of reviewers who agree to score each other's papers up.
          </p>
        </div>
      </section>

      {/* Why a graph */}
      <Section
        id="why"
        eyebrow="Why a graph"
        title="Why not the usual check, or just ask an AI?"
        intro="The usual check sees only what reviewers report. An AI given all the records was not reliable in our test, and the reliable ones were slow and costly. A graph query checks every pair, the same way every time, with the evidence."
        className="border-t bg-subtle"
      >
        <Reveal>
          <div className="rounded-xl bg-background"><CompareTable /></div>
          <p className="mt-4 max-w-3xl text-[14.5px] leading-relaxed text-muted-foreground">
            <span className="font-medium text-foreground">Our test, 10 December 2026.</span> Six AI models got the same question and rules, with the data pasted in: which of 36
            papers can one reviewer review? The smaller models missed up to 12 of 16 conflicts, linked the wrong people or gave no answer. The best were right, but took up to 8
            minutes and $2.51 for that one question. Fair Reviewer answers it from the graph in seconds.
          </p>
        </Reveal>
        <Reveal className="mt-4">
          <Disclosure summary="Two examples from the test">
            <DemoExamples />
          </Disclosure>
          <p className="mt-4 text-sm text-muted-foreground">
            <a href="/judges#why" className="font-medium text-foreground underline-offset-4 hover:underline">How we tested</a>
            {" · "}Collusion rings in computer-science reviewing are documented by{" "}
            <a className="underline underline-offset-4 hover:text-foreground" href={LINKS.littman} target="_blank" rel="noreferrer">Littman (CACM, 2021)</a>, and colluders can game
            text-matching assignment (<a className="underline underline-offset-4 hover:text-foreground" href={LINKS.jecmen} target="_blank" rel="noreferrer">Jecmen et al., CMU, 2024</a>).
          </p>
        </Reveal>
      </Section>

      {/* How it works */}
      <Section id="how" eyebrow="How it works" title="Three steps, all inside your browser." className="border-t">
        <div className="grid gap-6 md:grid-cols-3">
          {[
            { n: "01", icon: <Upload size={18} />, title: "Import", text: "Load the committee. Papers, reviewers and every member's publications from OpenAlex become one graph." },
            { n: "02", icon: <Network size={18} />, title: "Discover", text: "Graph queries find co-authors, shared co-authors, shared institutions and review loops, for every reviewer–paper pair." },
            { n: "03", icon: <ShieldCheck size={18} />, title: "Resolve", text: "Get the best experts with no conflict for every paper, and the evidence behind every change." },
          ].map((s, i) => (
            <Reveal key={s.n} delay={i * 0.06} className="rounded-xl border bg-background p-6">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="font-mono text-xs">{s.n}</span>
                {s.icon}
              </div>
              <h3 className="mt-6 font-semibold">{s.title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{s.text}</p>
            </Reveal>
          ))}
        </div>
        <p className="mt-6 text-sm text-muted-foreground">
          The graph stays in your browser. Only questions you ask the AI, and the facts it looks up to answer them, go to Cloudflare Workers AI, or to your own AI provider if
          you add a key.
        </p>
      </Section>

      {/* Relate */}
      <Section id="relate" eyebrow="Built on Relate" title="A graph database that runs inside your browser." className="border-t bg-subtle">
        <Reveal className="rounded-2xl border bg-background p-5 md:p-10">
          <div className="rounded-xl border-2 border-dashed border-foreground/25 p-4 md:p-7">
            <div className="mb-5 font-mono text-[13px] font-medium uppercase tracking-wider text-foreground/70">Your browser</div>
            <div className="grid items-center gap-5 md:grid-cols-[1fr_auto_1.25fr_auto_1fr]">
              <ArchBox title="Committee data" text="papers, reviewers, and their publications from OpenAlex" />
              <ArrowRight size={20} className="mx-auto rotate-90 text-foreground/50 md:rotate-0" aria-hidden />
              <div className="rounded-xl border-2 border-clean bg-clean-soft p-5">
                <div className="flex items-center gap-2 text-[17px] font-semibold"><Database size={18} /> Relate by Neo4j</div>
                <div className="mt-1 text-[14px] leading-snug text-foreground/70">graph database, running in the page as WebAssembly</div>
                <code className="mt-3 block overflow-x-auto whitespace-nowrap rounded-md bg-foreground px-3 py-2 font-mono text-[12px] text-background">{"(a:Reviewer)-[:FAVORED]->{2,6}(a)"}</code>
              </div>
              <ArrowRight size={20} className="mx-auto rotate-90 text-foreground/50 md:rotate-0" aria-hidden />
              <div className="grid gap-2.5">
                <ArchBox title="Conflicts" text="direct and through shared co-authors" />
                <ArchBox title="Review rings" text="loops of high scores" />
                <ArchBox title="Assignments" text="best experts, no conflicts" />
              </div>
            </div>
          </div>
          <div className="mx-auto h-9 w-px border-l-2 border-dashed border-loop/60" aria-hidden />
          <div className="mx-auto flex max-w-xl items-center gap-3 rounded-xl border border-loop/50 bg-loop-soft px-5 py-4">
            <Bot size={20} className="shrink-0 text-loop" />
            <div className="text-[14.5px] leading-snug">
              <span className="font-semibold">Cloudflare Workers AI, or your own key</span>
              <span className="block text-foreground/70">receives your question and the facts it needs; every fact it cites is re-checked against the graph</span>
            </div>
          </div>
          <p className="mt-7 text-center text-xl font-semibold tracking-tight">The graph finds the facts. AI explains them.</p>
        </Reveal>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {[
            { title: "Rules as queries", text: "Each check is a short Cypher query: chains of co-authors, loops of favours, shortest paths and expertise search." },
            { title: "One portable file", text: "The demo graph ships as a single Relate file. Open it from Python or the command line, or query it from an AI assistant (MCP)." },
            { title: "Nothing to install", text: "No server holds the committee's graph. It lives in this browser only, and Remove my data deletes it." },
          ].map((f) => (
            <Reveal key={f.title} className="rounded-xl border bg-background p-5">
              <h3 className="font-semibold">{f.title}</h3>
              <p className="mt-1.5 text-[14.5px] leading-relaxed text-muted-foreground">{f.text}</p>
            </Reveal>
          ))}
        </div>
      </Section>

      {/* Two ways to use it */}
      <Section id="use" eyebrow="Two ways to use it" title="Explore the demo, or check your own committee." className="border-t">
        <div className="grid gap-6 md:grid-cols-2">
          {[
            {
              icon: <FlaskConical size={18} />,
              tag: "Demo",
              title: "GraphLearn 2027",
              text: `A simulated conference on real research records: ${FACTS.submissions} papers, ${FACTS.reviewers} reviewers and ${FACTS.publications.toLocaleString("en-US")} real publications. About a minute to explore.`,
              points: ["Real researchers and publications from OpenAlex", "Simulated bids, scores and reported conflicts", "A planted ring of four fictional reviewers"],
              href: "/app",
              cta: "Launch the demo",
              primary: true,
            },
            {
              icon: <Upload size={18} />,
              tag: "Your committee",
              title: "Your conference, journal or grant panel",
              text: "Add your papers and reviewers as two spreadsheets. Fair Reviewer looks up each researcher on OpenAlex and runs the same checks.",
              points: ["Researchers identified by ORCID iD or OpenAlex id", "Files read in your browser, never uploaded", "Export conflicts and the assignment as CSV"],
              href: "/app/setup",
              cta: "Import your committee",
              primary: false,
            },
          ].map((c, i) => (
            <Reveal key={c.tag} delay={i * 0.06} className="flex flex-col rounded-xl border p-6 md:p-8">
              <div className="flex items-center gap-2 text-muted-foreground">
                {c.icon}
                <span className="font-mono text-xs uppercase tracking-wider">{c.tag}</span>
              </div>
              <h3 className="mt-5 text-xl font-semibold tracking-tight">{c.title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{c.text}</p>
              <ul className="mt-5 space-y-2 text-[14.5px]">
                {c.points.map((p) => (
                  <li key={p} className="flex gap-2.5">
                    <Check size={16} className="mt-0.5 shrink-0 text-muted-foreground" /> {p}
                  </li>
                ))}
              </ul>
              <div className="mt-auto pt-7">
                <LinkButton href={c.href} variant={c.primary ? "primary" : "outline"}>
                  {c.cta} <ArrowRight size={15} />
                </LinkButton>
              </div>
            </Reveal>
          ))}
        </div>
        <p className="mt-8 text-sm leading-relaxed text-muted-foreground">
          <span className="font-medium text-foreground">Built for</span> program chairs, area chairs, journal editors, grant panels, and thesis and award committees.{" "}
          <span className="font-medium text-foreground">Not built for</span> panels whose members do not publish research, such as hiring panels or tenders: the links come from
          publication records.
        </p>
      </Section>

      {/* CTA */}
      <section className="border-t">
        <div className="container-page py-20 text-center md:py-24">
          <Reveal>
            <h2 className="mx-auto max-w-2xl text-3xl font-semibold tracking-tight md:text-4xl">Fair peer review, with proof.</h2>
            <p className="mx-auto mt-4 max-w-xl text-[17px] text-muted-foreground">
              Start with the demo, then try it on your own conference, journal or grant committee.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <LinkButton href="/app" variant="primary" size="lg">Explore the live demo <ArrowRight size={16} /></LinkButton>
              <LinkButton href="/app/setup" variant="outline" size="lg">Check your own committee</LinkButton>
            </div>
            <p className="mt-6 flex flex-wrap justify-center gap-x-5 gap-y-1 text-sm text-muted-foreground">
              <a href="/judges" className="underline-offset-4 hover:text-foreground hover:underline">Brief for judges</a>
              <a href={LINKS.repo} target="_blank" rel="noreferrer" className="underline-offset-4 hover:text-foreground hover:underline">Source code</a>
              <a href="/judges#why" className="underline-offset-4 hover:text-foreground hover:underline">How we tested the AI</a>
              <a href="/judges#data" className="underline-offset-4 hover:text-foreground hover:underline">Where data lives</a>
            </p>
          </Reveal>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
