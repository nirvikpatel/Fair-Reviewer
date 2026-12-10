import { useEffect } from "react";
import { ArrowRight, Check, Database, FileCode2, FlaskConical, Globe, Lock, Network, ShieldCheck, Upload } from "lucide-react";
import { SiteFooter, SiteHeader } from "../components/SiteChrome";
import { HeroStory } from "../components/landing/HeroStory";
import { RingLoop } from "../components/landing/RingLoop";
import { CountUp, Reveal } from "../components/motion";
import { Code } from "../components/Code";
import { LinkButton } from "../components/ui";
import { CompareTable, DemoExamples } from "../components/WhyGraph";
import { useData } from "../state/data";
import { FACTS, LINKS } from "../content/facts";

const RING_QUERY = `// A collusion ring: favours that close into a loop.
MATCH p = (a:Reviewer)-[:FAVORED]->{2,6}(a)
RETURN [n IN nodes(p) | n.name] AS ring`;

function Section({ id, eyebrow, title, children, className }: { id?: string; eyebrow?: string; title: string; children: React.ReactNode; className?: string }) {
  return (
    <section id={id} className={`scroll-mt-20 py-20 md:py-28 ${className || ""}`}>
      <div className="container-page">
        <Reveal className="max-w-2xl">
          {eyebrow && <div className="mb-3 font-mono text-xs uppercase tracking-wider text-muted-foreground">{eyebrow}</div>}
          <h2 className="text-3xl font-semibold tracking-tight md:text-4xl">{title}</h2>
        </Reveal>
        <div className="mt-12">{children}</div>
      </div>
    </section>
  );
}

export default function Landing() {
  const { start } = useData();

  // Warm up the graph engine in the background once the page is idle, so the
  // dashboard opens instantly. Skipped on slow or data-saving connections, where
  // it would compete with the page itself; it also starts when a visitor points
  // at a dashboard link.
  useEffect(() => {
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (conn?.saveData || /(^|-)2g$|^3g$/.test(conn?.effectiveType || "")) return;
    const idle = (cb: () => void) => {
      if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(cb, { timeout: 6000 });
      else globalThis.setTimeout(cb, 3000);
    };
    const id = window.setTimeout(() => idle(start), 2500);
    const onIntent = (e: Event) => {
      if ((e.target as HTMLElement | null)?.closest?.('a[href^="/app"]')) start();
    };
    document.addEventListener("pointerover", onIntent);
    document.addEventListener("focusin", onIntent);
    return () => {
      window.clearTimeout(id);
      document.removeEventListener("pointerover", onIntent);
      document.removeEventListener("focusin", onIntent);
    };
  }, [start]);

  return (
    <div className="min-h-screen">
      <SiteHeader />

      {/* Hero */}
      <section className="relative overflow-hidden border-b">
        <div className="grid-bg pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]" />
        <div className="container-page relative grid items-center gap-12 py-16 md:py-24 lg:grid-cols-[1.05fr_1fr] [&>*]:min-w-0">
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
              <h1 className="mt-6 text-5xl font-semibold leading-[1.05] tracking-tighter md:text-6xl">
                Fair peer review,
                <br />
                with proof.
              </h1>
            </Reveal>
            <Reveal delay={0.1}>
              <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted-foreground">
                For the people who run peer review at conferences, journals and research funders. Fair Reviewer checks every reviewer against every paper using
                who has actually published with whom. It finds conflicts nobody reported and groups who score each other up, and shows the proof behind every
                warning.
              </p>
            </Reveal>
            <Reveal delay={0.15}>
              <div className="mt-8 flex flex-wrap gap-3">
                <LinkButton href="/app" variant="primary" size="lg">
                  Explore the demo <ArrowRight size={16} />
                </LinkButton>
                <LinkButton href="/app/setup" variant="outline" size="lg">
                  Check your own committee
                </LinkButton>
              </div>
              <p className="mt-4 text-sm text-muted-foreground">
                No sign-up.{" "}
                <a href="/#primer" className="font-medium text-foreground underline-offset-4 hover:underline">New to peer review? The 30-second version</a>
                {" · "}
                <a href="/judges" className="font-medium text-foreground underline-offset-4 hover:underline">Brief for judges</a>
              </p>
            </Reveal>
          </div>
          <div className="rounded-2xl border bg-background/70 p-4 shadow-sm backdrop-blur">
            <HeroStory />
          </div>
        </div>
      </section>

      {/* Peer review in 30 seconds, for visitors new to academic publishing */}
      <section id="primer" className="scroll-mt-20 border-b bg-subtle py-14 md:py-16">
        <div className="container-page">
          <Reveal>
            <div className="mb-2 font-mono text-xs uppercase tracking-wider text-muted-foreground">New to peer review?</div>
            <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">The 30-second version.</h2>
          </Reveal>
          <div className="mt-8 grid gap-4 md:grid-cols-4">
            {[
              { n: "1", title: "Researchers send papers", text: "A conference or journal receives research papers and must decide which ones to publish." },
              { n: "2", title: "Experts review them", text: "Other researchers, called reviewers, read each paper and give it a score. Usually three per paper." },
              { n: "3", title: "Reviewers must be neutral", text: "A reviewer should not judge a friend's or colleague's paper. That is called a conflict of interest." },
              { n: "4", title: "Today, people self-report", text: "Conferences mostly rely on reviewers to report their own conflicts. Fair Reviewer checks the real record instead." },
            ].map((x, i) => (
              <Reveal key={x.n} delay={i * 0.05} className="rounded-xl border bg-background p-5">
                <div className="flex h-7 w-7 items-center justify-center rounded-full border font-mono text-xs text-muted-foreground">{x.n}</div>
                <h3 className="mt-4 font-semibold">{x.title}</h3>
                <p className="mt-1.5 text-[14.5px] leading-relaxed text-muted-foreground">{x.text}</p>
              </Reveal>
            ))}
          </div>
          <Reveal className="mt-5">
            <p className="text-[14.5px] leading-relaxed text-muted-foreground">
              <span className="font-medium text-foreground">Two words you will see here.</span> A <span className="font-medium text-foreground">co-author</span> is someone
              you wrote a paper with. A <span className="font-medium text-foreground">collusion ring</span> is a group of reviewers who secretly agree to give each other's
              papers high scores.
            </p>
          </Reveal>
        </div>
      </section>

      {/* Problem */}
      <Section eyebrow="The problem" title="Today's checks miss the links that matter.">
        <div className="grid gap-px overflow-hidden rounded-xl border bg-border md:grid-cols-3">
          {[
            {
              title: "They trust people to speak up",
              text: "Most systems only check the conflicts reviewers report themselves. People forget, and people who cheat stay quiet.",
              stat: `${FACTS.undeclaredCoauthor}`,
              statLabel: "co-author conflicts in our demo that nobody reported",
            },
            {
              title: "They only look at direct links",
              text: "A reviewer who never wrote with the author, but often wrote with the same two people, passes every check.",
              stat: `${FACTS.hiddenTies}`,
              statLabel: "hidden links through shared co-authors in our demo",
            },
            {
              title: "Groups hide in loops",
              text: "Some reviewers secretly agree to ask for each other's papers and give them high scores. Each step looks normal; only the loop gives them away.",
              stat: `${FACTS.ringAvg} vs ${FACTS.othersAvg.toFixed(1)}`,
              statLabel: "average score from the group vs. everyone else (out of 10)",
            },
          ].map((p, i) => (
            <Reveal key={p.title} delay={i * 0.06} className="bg-background p-6 md:p-8">
              <h3 className="font-semibold">{p.title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{p.text}</p>
              <div className="mt-8 text-3xl font-semibold tracking-tight">{p.stat}</div>
              <div className="mt-1 text-sm text-muted-foreground">{p.statLabel}</div>
            </Reveal>
          ))}
        </div>
        <p className="mt-6 text-sm text-muted-foreground">
          Collusion rings in computer-science reviewing are documented by{" "}
          <a className="underline underline-offset-4 hover:text-foreground" href={LINKS.littman} target="_blank" rel="noreferrer">Littman (CACM, 2021)</a>; colluders can game
          text-matching assignment, as shown by{" "}
          <a className="underline underline-offset-4 hover:text-foreground" href={LINKS.jecmen} target="_blank" rel="noreferrer">Jecmen et al. (CMU, 2024)</a>.
        </p>
      </Section>

      {/* Why a graph */}
      <Section id="why" eyebrow="Why a graph" title="Why not the usual check, or just ask an AI?" className="border-t">
        <Reveal>
          <p className="-mt-6 mb-8 max-w-2xl text-[17px] leading-relaxed text-muted-foreground">
            The usual check only sees what reviewers report. Pasting all the records into an AI does not fix it: we asked six AI models the same question with the data in
            front of them. Across thousands of papers and the chains of co-authors between them, the smaller models connected the wrong people, missed up to 12 of 16 conflicts or
            gave no answer. The newest, most powerful models got it right, but took up to 8 minutes and about $2.50 for one question about one reviewer. A graph query checks every
            reviewer against every paper in seconds, gives the same answer every time and shows its proof.
          </p>
          <CompareTable />
        </Reveal>
        <Reveal className="mt-6">
          <DemoExamples />
          <p className="mt-4 text-sm text-muted-foreground">Examples from the demo conference, on real publication records. AI answers are from our test on 10 December 2026: the same rules and question, with the data pasted in. A conflict of interest is a relationship, not misconduct.</p>
        </Reveal>
      </Section>

      {/* How it works */}
      <Section id="how" eyebrow="How it works" title="Three steps, all inside your browser." className="border-t bg-subtle">
        <div className="grid gap-6 md:grid-cols-3">
          {[
            { n: "01", icon: <Globe size={18} />, title: "Map who knows whom", text: `Every reviewer's and author's published papers, from the public OpenAlex database, become one map of who wrote with whom and who worked where (${FACTS.nodes.toLocaleString("en-US")} people, papers and places in the demo).` },
            { n: "02", icon: <Network size={18} />, title: "Follow the links", text: "Fair Reviewer checks every reviewer against every paper: wrote together, worked together, share co-authors, or score each other up in a loop. Each check is a short query in the Relate graph database." },
            { n: "03", icon: <ShieldCheck size={18} />, title: "Assign with proof", text: "It picks the best-suited reviewers who have no conflict. Every warning shows the chain of people behind it and the papers that prove each link." },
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
      </Section>

      {/* Two ways to use it */}
      <Section id="use" eyebrow="Two ways to use it" title="Explore the demo, or check your own committee." className="border-t">
        <div className="grid gap-6 md:grid-cols-2">
          {[
            {
              icon: <FlaskConical size={18} />,
              tag: "Demo",
              title: "GraphLearn 2027",
              text: "A made-up academic conference built on real research records, so you can see every feature without uploading anything.",
              points: [
                `${FACTS.publications.toLocaleString("en-US")} real publications by ${FACTS.researchers.toLocaleString("en-US")} researchers, from OpenAlex`,
                "Simulated bids, scores and declared conflicts",
                "A planted ring of four fictional reviewers",
              ],
              href: "/app",
              cta: "Explore the demo",
              primary: true,
            },
            {
              icon: <Upload size={18} />,
              tag: "Your committee",
              title: "Your conference, journal or grant panel",
              text: "Add your papers and reviewers as two spreadsheets. Fair Reviewer looks up each researcher's publications on OpenAlex and runs the same checks.",
              points: [
                "Researchers identified by ORCID iD or OpenAlex id",
                "Files read in your browser, never uploaded",
                "Export conflicts and the assignment as CSV",
              ],
              href: "/app/setup",
              cta: "Check your own committee",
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
        <Reveal className="mt-10 grid gap-6 md:grid-cols-2">
          <div>
            <div className="text-sm font-medium">Built for academic peer review</div>
            <div className="mt-3 flex flex-wrap gap-2">
              {["Conference program chairs", "Area chairs", "Journal editors", "Grant panels", "Thesis and award committees"].map((x) => (
                <span key={x} className="rounded-full border px-3 py-1 text-sm text-muted-foreground">{x}</span>
              ))}
            </div>
          </div>
          <div>
            <div className="text-sm font-medium">Not built for</div>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              Panels whose members do not publish research, such as hiring panels, pitch competitions or tender reviews. Fair Reviewer finds conflicts from who published with
              whom, so it needs reviewers and authors with a research record.
            </p>
          </div>
        </Reveal>
      </Section>

      {/* Ring */}
      <section className="border-t py-20 md:py-28">
        <div className="container-page grid items-center gap-12 md:grid-cols-2 [&>*]:min-w-0">
          <Reveal>
            <div className="mb-3 font-mono text-xs uppercase tracking-wider text-muted-foreground">The pattern only a map of links can see</div>
            <h2 className="text-3xl font-semibold tracking-tight md:text-4xl">Four reviewers. No shared papers. One loop.</h2>
            <p className="mt-5 text-[17px] leading-relaxed text-muted-foreground">
              They work at four different universities and never wrote a paper together, so every usual check passes. But each one asked to review
              the next one's paper and gave it 9 or 10 out of 10, all the way around. One graph query that follows the links back to where it started
              finds the loop.
            </p>
            <div className="mt-6 space-y-3">
              <Code code={RING_QUERY} caption="queries/rings.cypher" />
              <p className="text-sm text-muted-foreground">The four people in the demo's ring are fictional, planted to show the pattern. A ring alert asks a human to look; it is not proof.</p>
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
      <Section id="results" eyebrow="Results on the demo conference" title="Every conflict removed, and the reviewers are almost as expert." className="border-t bg-subtle">
        <div className="grid gap-6 md:grid-cols-3">
          {[
            { label: "Reviewer slots with a conflict", from: FACTS.roundOneConflicted, to: 0, note: `of ${FACTS.roundOneSlots}, when assigned the usual way` },
            { label: "Ring members reviewing each other", from: FACTS.roundOneRing, to: 0, note: "reviewer slots, when assigned the usual way" },
          ].map((r) => (
            <Reveal key={r.label} className="rounded-xl border bg-background p-6">
              <div className="text-sm text-muted-foreground">{r.label}</div>
              <div className="mt-4 flex items-baseline gap-3">
                <span className="text-2xl font-medium text-muted-foreground line-through decoration-1">{r.from}</span>
                <ArrowRight size={16} className="text-muted-foreground" />
                <span className="text-5xl font-semibold tracking-tight text-clean"><CountUp from={r.from} to={r.to} /></span>
              </div>
              <div className="mt-2 text-sm text-muted-foreground">{r.note}</div>
            </Reveal>
          ))}
          <Reveal className="rounded-xl border bg-background p-6">
            <div className="text-sm text-muted-foreground">Average expertise match of assigned reviewers</div>
            <div className="mt-4 flex items-baseline gap-3">
              <span className="text-2xl font-medium text-muted-foreground">{FACTS.roundOneAffinity.toFixed(3)}</span>
              <ArrowRight size={16} className="text-muted-foreground" />
              <span className="text-5xl font-semibold tracking-tight"><CountUp from={FACTS.roundOneAffinity} to={FACTS.fairAffinity} decimals={3} /></span>
            </div>
            <div className="mt-2 text-sm text-muted-foreground">0 to 1, where 1 is a perfect match; almost every paper has an expert with no conflict</div>
          </Reveal>
        </div>
        <p className="mt-6 max-w-3xl text-sm leading-relaxed text-muted-foreground">
          The usual way: match reviewers to papers by topic, and skip only the conflicts reviewers declared. Fair Reviewer reassigned the same{" "}
          {FACTS.submissions} papers to {FACTS.reviewers} reviewers with every rule and the ring check. Reproduce the numbers with{" "}
          <code className="font-mono text-foreground">python scripts/verify.py</code>.
        </p>
      </Section>

      {/* Relate */}
      <Section id="relate" eyebrow="Built on Relate" title="A graph database that runs inside your browser." className="border-t">
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: <Database size={18} />, title: "In your browser", text: "Relate, Neo4j's embedded graph database, runs inside the web page (as WebAssembly). Confidential reviewing data stays on the organiser's computer." },
            { icon: <Network size={18} />, title: "Rules as queries", text: "Each check is a short query in Cypher, the graph query language: chains of co-authors, loops of favours, shortest paths and expertise search." },
            { icon: <FileCode2 size={18} />, title: "One file", text: "The whole map also ships as a single Relate file. Open it from Python or the command line, or let your own AI assistant query it (MCP)." },
            { icon: <Lock size={18} />, title: "AI that shows its sources", text: "The assistant can only look things up in the graph and must cite what it found. The app re-checks every source before showing it." },
          ].map((f, i) => (
            <Reveal key={f.title} delay={i * 0.05} className="rounded-xl border p-6">
              <div className="text-muted-foreground">{f.icon}</div>
              <h3 className="mt-5 font-semibold">{f.title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{f.text}</p>
            </Reveal>
          ))}
        </div>
      </Section>

      {/* CTA */}
      <section className="border-t">
        <div className="container-page py-20 text-center md:py-28">
          <Reveal>
            <h2 className="mx-auto max-w-2xl text-3xl font-semibold tracking-tight md:text-4xl">See it on a real research community.</h2>
            <p className="mx-auto mt-4 max-w-xl text-[17px] text-muted-foreground">
              Start with the demo, {FACTS.publications.toLocaleString("en-US")} real publications checked in your browser. Then try it on your own conference, journal or grant committee.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <LinkButton href="/app" variant="primary" size="lg">Explore the demo <ArrowRight size={16} /></LinkButton>
              <LinkButton href="/app/setup" variant="outline" size="lg">Check your own committee</LinkButton>
            </div>
            <p className="mt-6 text-sm text-muted-foreground">
              <a href={LINKS.repo} target="_blank" rel="noreferrer" className="underline-offset-4 hover:text-foreground hover:underline">View the source</a>
            </p>
          </Reveal>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
