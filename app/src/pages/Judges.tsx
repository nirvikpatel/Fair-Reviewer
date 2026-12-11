import type { ReactNode } from "react";
import { ArrowRight, ExternalLink } from "lucide-react";
import { SiteFooter, SiteHeader } from "../components/SiteChrome";
import { ArchitectureDiagram, Flow, ModelDiagram } from "../components/diagrams";
import { Code } from "../components/Code";
import { LinkButton } from "../components/ui";
import { Reveal } from "../components/motion";
import { CompareTable, DemoExamples } from "../components/WhyGraph";
import { FACTS, LINKS } from "../content/facts";
import { retainedShare } from "../lib/numbers";

const TOC = [
  ["summary", "In 60 seconds"],
  ["criteria", "Judging criteria"],
  ["pitch", "Pitch"],
  ["words", "Words used here"],
  ["problem", "Problem"],
  ["why", "Why a graph, not AI alone"],
  ["use-case", "Who it's for"],
  ["tour", "Product tour"],
  ["relate", "How it uses Relate"],
  ["architecture", "Architecture"],
  ["data", "Where data lives"],
  ["ai", "Grounded AI"],
  ["security", "Security"],
  ["verify", "Verify it yourself"],
  ["limits", "Limits"],
] as const;

function H2({ id, children, kicker }: { id: string; children: ReactNode; kicker: string }) {
  return (
    <div id={id} className="scroll-mt-24">
      <div className="font-mono text-xs uppercase tracking-wider text-muted-foreground">{kicker}</div>
      <h2 className="mt-2 text-2xl font-semibold tracking-tight">{children}</h2>
    </div>
  );
}

function P({ children }: { children: ReactNode }) {
  return <p className="mt-4 text-[15.5px] leading-relaxed text-muted-foreground">{children}</p>;
}

function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="mt-6 overflow-x-auto rounded-lg border">
      <table className="w-full text-sm">
        <thead className="table-head border-b bg-subtle">
          <tr>{head.map((h) => <th key={h}>{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((r, i) => (
            <tr key={i} className="table-row">
              {r.map((c, j) => <td key={j} className={j === 0 ? "font-medium" : "text-muted-foreground"}>{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The contest's five criteria and points (Official Rules, section 5), each with the evidence for it. */
const CRITERIA: { name: string; points: number; text: string; links: [string, string][] }[] = [
  {
    name: "Relate and connected context",
    points: 30,
    text: "Relate is the only database. Conflicts follow chains of co-authors, a ring is one cycle query, assignments use vector search, and every AI citation is re-checked with Cypher, all in the browser.",
    links: [["/judges#relate", "How it uses Relate"], ["/app/query", "Cypher console"], ["/app/ring", "Ring alert"]],
  },
  {
    name: "Functionality and completeness",
    points: 25,
    text: "The whole workflow runs on the live graph: findings with evidence, a conflict-free assignment, the ring alert, grounded AI answers, an audit log, and the same checks on your own committee.",
    links: [["/app", "Live dashboard"], ["/judges#tour", "Product tour"], ["/app/setup", "Your committee"]],
  },
  {
    name: "Usefulness",
    points: 20,
    text: `For program chairs, journal editors and grant panels: ${FACTS.undeclaredCoauthor} co-author conflicts nobody reported, and ${FACTS.roundOneConflicted} conflicted reviewer slots down to 0.`,
    links: [["/judges#use-case", "Who it's for"], ["/app/assign/S-05", "Assignment"]],
  },
  {
    name: "Documentation and reproducibility",
    points: 15,
    text: "A README with setup steps, the graph as one Relate file, a script that reproduces every number, and the AI test's full method.",
    links: [[LINKS.readme, "README"], ["/judges#verify", "Verify it yourself"], [LINKS.aiTest, "AI test method"]],
  },
  {
    name: "Creativity",
    points: 10,
    text: "Collusion rings found as loops in a graph, and an AI assistant that can only cite facts the graph confirms.",
    links: [["/judges#why", "Why a graph"], ["/judges#ai", "Grounded AI"]],
  },
];

const M = ({ children }: { children: ReactNode }) => <code className="rounded bg-muted px-1 py-0.5 font-mono text-[13px] text-foreground">{children}</code>;

export default function Judges() {
  return (
    <div className="min-h-screen">
      <SiteHeader active="judges" />
      <div className="container-page grid gap-12 py-12 lg:grid-cols-[200px_1fr] lg:py-16">
        <aside className="hidden lg:block">
          <nav className="sticky top-24 space-y-1 text-sm" aria-label="On this page">
            <div className="mb-3 text-xs font-medium text-muted-foreground">On this page</div>
            {TOC.map(([id, label]) => (
              <a key={id} href={`/judges#${id}`} className="block rounded px-2 py-1 text-muted-foreground hover:bg-accent hover:text-foreground">{label}</a>
            ))}
          </nav>
        </aside>

        <article className="min-w-0 max-w-3xl space-y-20">
          <Reveal>
            <div className="font-mono text-xs uppercase tracking-wider text-muted-foreground">For judges</div>
            <h1 className="mt-3 text-4xl font-semibold tracking-tight md:text-5xl">The brief</h1>
            <p className="mt-5 text-lg leading-relaxed text-muted-foreground">
              Everything you need to evaluate Fair Reviewer in five minutes: what it does, who it helps, how it uses Relate, where the data lives and how it is secured.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <LinkButton href="/app" variant="primary">Open the demo dashboard <ArrowRight size={15} /></LinkButton>
              <LinkButton href={LINKS.repo}>Source and README <ExternalLink size={14} /></LinkButton>
            </div>
          </Reveal>

          <section id="summary" className="scroll-mt-24 rounded-2xl border p-6 md:p-8">
            <div className="font-mono text-xs uppercase tracking-wider text-muted-foreground">Relate hackathon · judges' brief</div>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight">Fair Reviewer in 60 seconds</h2>
            <dl className="mt-5 grid gap-5 text-[15px] leading-relaxed sm:grid-cols-2">
              <div>
                <dt className="font-semibold">The problem</dt>
                <dd className="mt-1 text-muted-foreground">Review committees miss conflicts nobody reported, links that run through shared co-authors, and groups who score each other up.</dd>
              </div>
              <div>
                <dt className="font-semibold">The solution</dt>
                <dd className="mt-1 text-muted-foreground">A graph app in the browser that checks every reviewer against every paper, shows the evidence for each finding, and proposes a conflict-free assignment.</dd>
              </div>
            </dl>
            <div className="mt-6 grid gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-4">
              {[
                [FACTS.pairs.toLocaleString("en-US"), "reviewer–paper pairs checked"],
                [FACTS.relationships.toLocaleString("en-US"), "relationships in the graph"],
                [`${FACTS.roundOneConflicted} to 0`, "conflicted reviewer slots"],
                [retainedShare(FACTS.roundOneAffinity, FACTS.fairAffinity), "of the expertise match retained"],
              ].map(([v, l]) => (
                <div key={l} className="bg-background p-4">
                  <div className="text-2xl font-semibold tracking-tight tabular-nums">{v}</div>
                  <div className="mt-0.5 text-[13px] text-muted-foreground">{l}</div>
                </div>
              ))}
            </div>
            <div className="mt-6 text-[15px] leading-relaxed">
              <span className="font-semibold">Why Relate.</span>{" "}
              <span className="text-muted-foreground">
                Multi-hop paths, cycle detection and vector search run as Cypher inside the browser, so the committee's graph never leaves the machine, and every flag and
                every AI citation is checked against the same graph.
              </span>
            </div>
            <div className="mt-6">
              <div className="text-[15px] font-semibold">What to try first</div>
              <ol className="mt-2 grid gap-2 sm:grid-cols-2">
                {[
                  ["/app/ring", "Investigate the review ring"],
                  ["/app/conflicts", "Open a hidden link's evidence (search Jian Tang, then S-05)"],
                  ["/app/assign/S-05", "Compare expertise matching with the fair assignment"],
                  ["/app/query", "Run the Cypher yourself"],
                ].map(([to, label], i) => (
                  <li key={to}>
                    <a href={to} className="group flex items-center gap-3 rounded-lg border px-3 py-2.5 text-sm hover:bg-subtle">
                      <span className="font-mono text-xs text-muted-foreground">{i + 1}</span>
                      <span className="flex-1">{label}</span>
                      <ArrowRight size={14} className="text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                    </a>
                  </li>
                ))}
              </ol>
            </div>
            <p className="mt-6 border-t pt-4 text-[13.5px] text-muted-foreground">
              Real publication records from OpenAlex; the conference, bids, scores and reported conflicts are simulated, and the ring is four fictional people.
            </p>
          </section>

          <section>
            <H2 id="criteria" kicker="Judging criteria">Where to find the evidence for each criterion</H2>
            <P>In the order of the official points. Every link opens the live app or the part of this brief that shows it.</P>
            <div className="mt-6 overflow-x-auto rounded-lg border">
              <table className="w-full min-w-[560px] text-sm">
                <thead className="table-head border-b bg-subtle">
                  <tr><th className="!pl-4">Criterion</th><th>What to look at</th><th className="!pr-4">Open</th></tr>
                </thead>
                <tbody className="divide-y">
                  {CRITERIA.map((c) => (
                    <tr key={c.name} className="table-row">
                      <td className="!pl-4">
                        <div className="font-medium">{c.name}</div>
                        <div className="text-[13px] text-muted-foreground">{c.points} points</div>
                      </td>
                      <td className="text-muted-foreground">{c.text}</td>
                      <td className="!pr-4">
                        <ul className="space-y-1">
                          {c.links.map(([to, label]) => (
                            <li key={to}>
                              <a
                                href={to}
                                {...(to.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {})}
                                className="inline-flex items-center gap-1 whitespace-nowrap font-medium underline-offset-4 hover:underline"
                              >
                                {label} {to.startsWith("http") ? <ExternalLink size={12} /> : <ArrowRight size={13} />}
                              </a>
                            </li>
                          ))}
                        </ul>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section>
            <H2 id="pitch" kicker="Pitch">Fair academic peer review, with proof</H2>
            <P>
              Fair Reviewer is for <span className="font-medium text-foreground">academic peer review</span>: the program chairs, journal editors and grant panels who assign
              researchers to review research. It builds a graph of who actually published with whom from real publication records, and checks every reviewer against every
              paper by following those connections. It finds conflicts nobody declared, ties that run through shared co-authors, and collusion rings that only show up as a
              loop. Every flag opens the path that proves it.
            </P>
            <div className="mt-6 grid gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-3">
              {[
                [FACTS.roundOneConflicted, 0, `conflicted reviewer slots of ${FACTS.roundOneSlots}, when assigned the usual way`],
                [FACTS.roundOneRing, 0, "slots where ring members reviewed each other"],
                [FACTS.roundOneAffinity.toFixed(3), FACTS.fairAffinity.toFixed(3), "average expertise match: fairness costs almost nothing"],
              ].map(([from, to, l]) => (
                <div key={String(l)} className="bg-background p-5">
                  <div className="flex items-center gap-2 text-2xl font-semibold tracking-tight tabular-nums">
                    <span className="text-muted-foreground">{from}</span> <ArrowRight size={16} className="text-muted-foreground" /> {to}
                  </div>
                  <div className="mt-1 text-[13px] text-muted-foreground">{l}</div>
                </div>
              ))}
            </div>
          </section>

          <section>
            <H2 id="words" kicker="Words used here">New to peer review? Twelve terms in plain English</H2>
            <Table
              head={["Term", "What it means"]}
              rows={[
                ["Peer review", "Before a conference or journal publishes a research paper, other researchers read it and score it."],
                ["Reviewer", "A researcher who reads a paper and scores it. A paper usually gets three."],
                ["Program chair", "The person who runs reviewing for a conference and decides who reviews which paper."],
                ["Conflict of interest", "A reason a reviewer might not be neutral about a paper, such as having worked with its author."],
                ["Co-author", "Someone you wrote a paper with."],
                ["Reported (declared) conflict", "A conflict the reviewer told the conference about themselves. Today's checks mostly rely on these."],
                ["Hidden link", "A reviewer and an author never wrote together, but both wrote with the same two or more people."],
                ["Bid", "Before reviewing, reviewers say which papers they would like to review."],
                ["Collusion ring", "Reviewers who secretly agree to ask for each other's papers and give them high scores."],
                ["Expertise match", "How close a reviewer's past papers are to the paper's topic, from 0 to 1."],
                ["OpenAlex, ORCID iD", "OpenAlex is a free public database of research papers. An ORCID iD is a researcher's unique id number."],
                ["Graph, Relate, Cypher", "A graph stores people and the links between them. Relate is Neo4j's graph database that runs in the browser; Cypher is its query language."],
              ]}
            />
          </section>

          <section>
            <H2 id="problem" kicker="Problem">Today's checks trust what people report, and only look at direct links</H2>
            <P>
              Collusion rings in computer-science peer review are documented: groups of reviewers secretly arrange to review each other's papers and score them up
              (<a className="text-foreground underline underline-offset-4" href={LINKS.littman} target="_blank" rel="noreferrer">Littman, CACM 2021</a>). People who collude can also
              trick the automatic matching of reviewers to papers (<a className="text-foreground underline underline-offset-4" href={LINKS.jecmen} target="_blank" rel="noreferrer">Jecmen et al., CMU 2024</a>),
              and in one study of reviewer bids, undetected colluders got up to 30% of each other's papers
              (<a className="text-foreground underline underline-offset-4" href={LINKS.bidding} target="_blank" rel="noreferrer">arXiv 2402.07860</a>).
            </P>
            <P>
              Systems such as OpenReview, a widely used reviewing platform, find conflicts mainly from relationships and email domains that people enter themselves. A chatbot
              cannot fill the gap: the answer needs the publication history of hundreds of people and the chains between them, checked completely and the same way every time.
              That is a graph query.
            </P>
          </section>

          <section>
            <H2 id="why" kicker="Why a graph, not AI alone">The usual check, a chatbot and Fair Reviewer, side by side</H2>
            <P>
              The usual check only sees what reviewers declared. Pasting the data into an AI is not enough either: in our test on 10 December 2026, six AI models got the same
              question and rules with the data in front of them. The smaller ones connected the wrong people, missed up to 12 of 16 conflicts or gave no answer; the newest were
              right but took up to 8 minutes and $2.51 for one question, and every record went to the AI provider. In Fair Reviewer the graph decides and the AI only
              explains: it can call graph tools and nothing else, and every fact it cites is re-checked with Cypher.
            </P>
            <div className="mt-6">
              <CompareTable />
            </div>
            <div className="mt-6">
              <DemoExamples stacked />
            </div>
            <P>
              Try the first question in the dashboard's Ask the graph, and the second on the Conflicts page (search for S-05). The full method, every model's answer and what
              the test does not show are in <a className="text-foreground underline underline-offset-4" href={LINKS.aiTest} target="_blank" rel="noreferrer">docs/ai-test.md</a>.
              A conflict of interest is a relationship, not misconduct.
            </P>
          </section>

          <section>
            <H2 id="use-case" kicker="Who it's for">A program chair, two weeks before reviews go out</H2>
            <P>
              Users: conference program chairs and area chairs, journal editors, grant-panel organisers, thesis and award committees. That is, academic peer review, where
              reviewers and authors are researchers with public publication records.
            </P>
            <Table
              head={["Setting", "Fits?", "Why"]}
              rows={[
                ["Conference reviewing", "Yes", "The demo case: papers, reviewers, bids and scores."],
                ["Journal reviewing", "Yes", "An editor picks reviewers for a manuscript; same checks, fewer papers."],
                ["Grant panels", "Yes", "Applicants and reviewers are researchers; proposals take the place of papers."],
                ["Thesis examiners, research awards", "Yes", "Is the examiner a recent collaborator of the candidate?"],
                ["Hiring, pitch competitions, tenders", "No", "Their members rarely publish, so OpenAlex has no links between them. The rules and screens would carry over; the link data would not."],
              ]}
            />
            <P>The journey the dashboard supports:</P>
            <div className="mt-6">
              <Flow
                steps={[
                  { title: "Load the committee", text: "Papers, reviewers and their publication history become one graph." },
                  { title: "Review the alerts", text: "A ring, conflicted assignments, co-authors nobody declared." },
                  { title: "Check the proof", text: "Each flag shows the path, the papers and the query." },
                  { title: "Reassign fairly", text: "Best experts with no conflicts; strong matches kept off are listed." },
                  { title: "Record decisions", text: "Exclusions, approvals and flags go to an audit log; CSV for OpenReview." },
                ]}
              />
            </div>
          </section>

          <section>
            <H2 id="tour" kicker="Product tour">Two modes, seven places to click</H2>
            <P>
              The dashboard has a <span className="font-medium text-foreground">Demo / Your committee</span> switch at the top. The demo (the default) is GraphLearn 2027, an academic
              conference built on real OpenAlex records with simulated reviewing. Your committee runs the same screens on a real conference, journal or grant committee from two CSV
              files; a one-click sample shows it working.
            </P>
            <ul className="mt-6 divide-y rounded-lg border">
              {[
                ["/app", "Overview (the dashboard home)", "What needs attention, with the numbers: the ring, conflicted slots, co-author conflicts nobody reported, and the usual assignment vs. Fair Reviewer's proposal."],
                ["/app/ask", "Ask the graph", "Ask in plain English. The assistant can only use graph tools, and every cited fact is re-checked: green means the graph confirms it."],
                ["/app/ring", "Ring alert", "Four reviewers who never wrote together scored each other's papers 9.4 while others gave 4.0. One quantified path pattern finds the loop."],
                ["/app/conflicts", "Conflicts", "All 2,736 reviewer-paper pairs. Open any row for the path, the OpenAlex publications and the Cypher. Change the policy and every rule re-runs."],
                ["/app/assign/S-05", "Assignment", "Expertise matching alone vs. the graph-aware pick, with the strong matches kept off and why. Add a real researcher live from OpenAlex."],
                ["/app/query", "Cypher console", "Run any of the app's queries, as a table or a graph."],
                ["/app/setup", "Your committee", "Upload papers.csv and reviewers.csv (ORCID iDs or OpenAlex ids), or click Try the sample files: 8 real recommender-systems papers and 24 real reviewers, built into a graph in a few seconds."],
              ].map(([to, title, text]) => (
                <li key={to}>
                  <a href={to} className="group flex items-start justify-between gap-4 px-4 py-4 hover:bg-subtle">
                    <span>
                      <span className="block font-medium">{title}</span>
                      <span className="mt-0.5 block text-sm text-muted-foreground">{text}</span>
                    </span>
                    <ArrowRight size={16} className="mt-1 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                  </a>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <H2 id="relate" kicker="How it uses Relate">The graph does the work</H2>
            <P>
              Relate is the only database. The browser and the Python build load the same data with the same statements, and the app and <M>scripts/verify.py</M> run the same
              Cypher files, so the numbers match everywhere.
            </P>
            <div className="mt-6 overflow-x-auto rounded-lg border p-4"><div className="min-w-[620px]"><ModelDiagram /></div></div>
            <Table
              head={["Need", "Relate feature", "Where"]}
              rows={[
                ["Private, zero-install analysis", <>WebAssembly build in a Web Worker</>, <M>app/src/graph/db.worker.ts</M>],
                ["A portable artifact", <>single-file store, <M>data/conference.rl</M></>, <M>data/make_store.py</M>],
                ["Conflict rules", "parameterised Cypher patterns, NOT EXISTS subqueries", <M>queries/conflicts.cypher</M>],
                ["Collusion rings", <>quantified path pattern back to the start, <M>{"(a)-[:FAVORED]->{2,6}(a)"}</M></>, <M>queries/rings.cypher</M>],
                ["Derived edges", <>MERGE of FAVORED edges at load time</>, <M>queries/derive.cypher</M>],
                ["Expertise matching", "vector() properties, vector index, SEARCH, cosine similarity", <M>queries/matching.cypher</M>],
                ["How two people connect", "SHORTEST 1 path selector", <M>connection-path</M>],
                ["Name lookup for the AI", "full-text index and SEARCH", <M>queries/schema.cypher</M>],
                ["Accountability", "audit ledger written into the same graph", <M>app/src/ledger/ledger.ts</M>],
                ["Agents outside the app", <>relate serve --mcp over the .rl file</>, "README"],
              ]}
            />
            <div className="mt-6">
              <Code
                caption="queries/conflicts.cypher · hidden link"
                code={`MATCH (r:Reviewer)-[c1:COAUTHOR]-(m:Person)-[c2:COAUTHOR]-(a:Person)-[:SUBMITTED]->(s:Submission)
WHERE r <> a AND m <> r AND m <> a
  AND c1.lastYear >= $sharedSince AND c2.lastYear >= $sharedSince
  AND NOT EXISTS { MATCH (r)-[c:COAUTHOR]-(a) WHERE c.lastYear >= $coauthorSince }
WITH r, s, a, collect(DISTINCT m.id) AS via
WHERE size(via) >= $minShared
RETURN r.id AS reviewer, s.id AS submission, a.id AS author, via`}
              />
            </div>
          </section>

          <section>
            <H2 id="architecture" kicker="Architecture">Three places, one direction of trust</H2>
            <P>The browser holds the data and does the analysis. Cloudflare serves files and a narrow, budgeted AI endpoint. OpenAlex is the public source.</P>
            <div className="mt-6 overflow-x-auto rounded-lg border p-4"><div className="min-w-[680px]"><ArchitectureDiagram /></div></div>
          </section>

          <section>
            <H2 id="data" kicker="Where data lives">Nothing about the committee is stored on a server</H2>
            <Table
              head={["Data", "Where it lives", "Leaves the browser?"]}
              rows={[
                ["Publication graph (people, papers, co-authorship)", "Relate, in memory, in a Web Worker", "No"],
                ["Conflicts, assignments, ring analysis", "computed in the browser", "No; exports are downloads you start"],
                ["Audit log (decisions, AI runs)", "the same graph, plus localStorage", "No"],
                ["Your AI question and compact tool results", "sent to the Worker, then Workers AI; with your own key (Settings), straight from the browser to that provider", "Yes, only these; not logged or stored by the app"],
                ["Your own AI API key, if you add one", "this tab, or this browser if you tick Remember", "Only to the provider you chose"],
                ["Live researcher lookup", "sent from the browser straight to OpenAlex", "The name you search"],
                ["Your committee: papers.csv, reviewers.csv, pairs.csv", "read and parsed in the browser", "No; titles, abstracts, bids and scores never leave"],
                ["Your committee: publication lookups", "sent from the browser straight to OpenAlex", "ORCID iDs and OpenAlex ids only"],
                ["Your committee: the built graph", "Relate in the tab, plus this browser's IndexedDB", "No; \"Remove my data\" deletes it"],
                ["Your committee: expertise matching", "TF-IDF vectors computed in the browser", "No; the demo's neural embeddings are not used for your text"],
                ["The app's code, the demo graph and the Relate engine (public files, no committee data)", "a copy of this build on Cloudflare Pages, which many networks reach faster than workers.dev, with this site as the fallback; on a slow connection the engine also from jsDelivr, a public CDN, accepted only if its SHA-256 matches this build", "Nothing is sent; each host sees your IP address, like any website"],
                ["Budget counters", "Cloudflare Durable Object", "Keyed hash of the visitor IP and costs only"],
                ["Source records", "OpenAlex (CC0)", "Public data"],
              ]}
            />
            <div id="data-provenance" className="mt-10">
              <h3 className="font-semibold">Real and simulated</h3>
              <P>
                Real: {FACTS.publications.toLocaleString()} publications (2019–2026) by {FACTS.researchers.toLocaleString()} researchers in OpenAlex's topic "Advanced Graph Neural Networks", with their
                co-authors and institutions; 32 real 2025 papers are used as pretend submissions. Simulated: the conference, bids, the first review scores and the lists of reported conflicts, which real
                conferences never publish. The ring is four fictional reviewers, two fictional shared co-authors and fictional institutions; <M>scripts/verify.py</M> fails if a real person
                ever appears in a ring. A conflict of interest is a relationship, not misconduct.
              </P>
            </div>
          </section>

          <section>
            <H2 id="ai" kicker="Grounded AI">An assistant that cannot make things up quietly</H2>
            <P>
              The model (gpt-oss-120b on Workers AI) never sees the graph and never writes Cypher. It can only call eight tools that run in the browser. Every fact a tool returns carries an
              evidence id with its own Cypher re-check, and the app re-runs that check for each citation in the answer. To try another model, open Settings in the dashboard and paste
              your own OpenAI, Anthropic, Google Gemini or OpenRouter key: the browser calls that provider directly with the same prompt and tools, and the key never reaches this server.
            </P>
            <div className="mt-6">
              <Flow
                accent={4}
                steps={[
                  { title: "Question", text: "Typed by the chair." },
                  { title: "Tool call", text: "The model picks a graph tool, such as check_conflict." },
                  { title: "Graph walk", text: "The tool runs Cypher in the browser and returns facts with ids like E3." },
                  { title: "Answer", text: "The model must cite ids for every fact." },
                  { title: "Re-check", text: "The app re-runs each id's query: green if the graph confirms it, red if not." },
                ]}
              />
            </div>
            <P>Each answer, every tool call, the nodes it touched and the cited evidence are written back into the graph, so "what did the AI look at?" is a query on the Audit log.</P>
          </section>

          <section>
            <H2 id="security" kicker="Security">Defence in depth for a public demo</H2>
            <div className="mt-6">
              <Flow
                steps={[
                  { title: "Same origin only", text: "Cross-origin requests to /api are refused." },
                  { title: "Validate", text: "Size caps, allowed roles and tools, JSON tool results." },
                  { title: "Signed turns", text: "Assistant turns carry an HMAC; invented history is rejected." },
                  { title: "Reserve", text: "Worst-case cost reserved in a Durable Object; refused past the cap." },
                  { title: "Settle", text: "Real cost from Workers AI replaces the reservation." },
                ]}
              />
            </div>
            <ul className="mt-6 space-y-3 text-[15px] leading-relaxed text-muted-foreground">
              <li><span className="font-medium text-foreground">Hard spend cap.</span> AI spend can never pass $5 per UTC day, even under concurrent load; each visitor (keyed hash of the IP, IPv6 by /64) also has a daily dollar allowance.</li>
              <li><span className="font-medium text-foreground">Not a free chatbot.</span> The system prompt and tools are fixed server-side, and only the model's own signed turns can be replayed.</li>
              <li><span className="font-medium text-foreground">Strict browser policy.</span> Content-Security-Policy allows scripts only from this site and its own Pages copy (plus <M>wasm-unsafe-eval</M> for the engine); the one inline script, the file loader, is pinned by its SHA-256; no third parties; HSTS, frame denial, nosniff.</li>
              <li><span className="font-medium text-foreground">Untrusted text stays text.</span> OpenAlex titles and model output render as React text; the prompt treats tool output as data; every claim is re-checked; CSV exports neutralise formulas.</li>
              <li><span className="font-medium text-foreground">Secrets server-side.</span> The signing secret and optional OpenAlex key are Worker secrets, never shipped to the browser.</li>
              <li><span className="font-medium text-foreground">Injection-safe queries.</span> User and model input always reach Cypher as parameters, never as query text.</li>
            </ul>
          </section>

          <section>
            <H2 id="verify" kicker="Verify it yourself">Same graph, outside the app</H2>
            <P>The repository ships the graph as one Relate file. These run against it:</P>
            <div className="mt-6 space-y-4">
              <Code caption="terminal" code={`pip install relate-db==1.6.0\npython scripts/verify.py      # runs the app's queries; fails if a real person is in a ring`} />
              <Code caption="python" code={`import relate\nwith relate.connect("data/conference.rl", read_only=True) as db:\n    print(db.execute("MATCH p = (a:Reviewer)-[:FAVORED]->{4}(a) RETURN [n IN nodes(p) | n.name] AS ring LIMIT 1").fetchall())`} />
              <Code caption="your own agent over MCP" code={`relate serve --mcp stdio --database data/conference.rl --read-only`} />
            </div>
          </section>

          <section>
            <H2 id="limits" kicker="Limits">What it does not do</H2>
            <ul className="mt-6 list-disc space-y-2 pl-5 text-[15px] leading-relaxed text-muted-foreground">
              <li>OpenAlex sometimes merges or splits people with the same name; every flag links to its publications so a chair can check.</li>
              <li>Same-institution conflicts come from publication affiliations, which can trail a move by a year.</li>
              <li>A ring alert asks for human review; it is never proof.</li>
              <li>The demo graph fits a browser tab comfortably; a very large committee would run from the .rl file on a laptop.</li>
              <li>
                Your committee needs ORCID iDs or OpenAlex ids, not names, and is limited to 400 people without an OpenAlex key (1,500 with one), using each person's last 8 years and up
                to 200 publications. Its built-in expertise matching is word-based; a chair can upload their own scores instead.
              </li>
            </ul>
          </section>

          <section className="rounded-xl border p-6">
            <h2 className="text-lg font-semibold">Ready to try it?</h2>
            <p className="mt-1 text-sm text-muted-foreground">The dashboard loads the whole graph into your browser in about two seconds.</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <LinkButton href="/app" variant="primary">Open the demo dashboard <ArrowRight size={15} /></LinkButton>
              <LinkButton href="/app/ring">Start with the ring alert</LinkButton>
            </div>
          </section>
        </article>
      </div>
      <SiteFooter />
    </div>
  );
}
