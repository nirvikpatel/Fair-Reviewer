# Fair Reviewer: conflict checks for academic peer review

**For conference program chairs, journal editors and grant panels: find hidden reviewer conflicts and collusion rings before the reviews go out, with a Relate graph that runs in your browser.**

[**Live demo: fair-reviewer.nirvik.workers.dev**](https://fair-reviewer.nirvik.workers.dev) · [Dashboard](https://fair-reviewer.nirvik.workers.dev/app) · [Brief for judges](https://fair-reviewer.nirvik.workers.dev/judges) · built for the [Relate by Neo4j Hackathon](https://relate.devpost.com/) · Apache-2.0

![Fair Reviewer: Ask the graph](docs/img/home.png)

**Scope: academic peer review.** Fair Reviewer finds conflicts from who published with whom, using researchers' public publication records in [OpenAlex](https://openalex.org). It fits conferences, journals, grant panels, thesis examiners and research awards, where reviewers and authors are researchers. It does not suit panels whose members rarely publish (hiring, pitch competitions, tenders): OpenAlex has no links between those people.

Program chairs assign thousands of papers to reviewers. Conflict checks today mostly trust what reviewers declare in their profiles, and only look one step away. Fair Reviewer builds a graph of who actually wrote with whom (from real OpenAlex publication records), loads it into [Relate](https://relatedb.ai) running as WebAssembly in the browser, and checks every reviewer against every paper by following the connections: co-authors, shared institutions, two-hop "hidden links", and cycles of reviewers favouring each other. Every flag comes with the path that proves it.

On the demo conference (36 papers, 76 reviewers, 4,216 real publications):

| | The usual way: topic matching + reported conflicts | Fair Reviewer |
|---|---|---|
| Reviewer slots with a conflict | **27** of 108 | **0** |
| Slots with a hidden link (shared co-authors) | **6** | **0** |
| Ring members reviewing each other | **8** | **0** |
| Average topic match of assigned reviewers | 0.880 | 0.876 |

Fairness costs almost nothing in expertise: for nearly every paper there is another expert without a conflict, and the graph knows who they are.

### Why a graph, not the usual check or an AI given the data

| | The usual check (reported conflicts, email domains) | An AI given the data (our test, 10 Dec 2026) | Fair Reviewer |
|---|---|---|---|
| Follows links through shared co-authors | No: direct links only | Partly: missed many and linked the wrong people | Yes: chains of co-authors |
| Finds reviewers who score each other up in a loop | No: checks pairs, not loops | Partly: only if it traces every loop by reading tables | Yes: one cycle query |
| Checks every reviewer against every paper | Partly: only what was reported | No: up to 8 minutes and $2.51 for one reviewer | Yes: all pairs, in seconds |
| Same answer every time, with the evidence | Yes: simple rules, no evidence shown | No: answers changed between runs | Yes: path, papers and Cypher per flag |
| Committee data stays with the chair | Yes | No: every record goes to the AI provider | Yes: the graph runs in your browser |

In the test, six AI models got the same question and rules with the data pasted in: which of 36 papers can one reviewer review? The four smaller models were wrong or gave no answer; the two newest Gemini models were right, in 2 to 8 minutes and for up to $2.51. Fair Reviewer answers from the graph in seconds. Method, every answer and what the test does not show: [`docs/ai-test.md`](docs/ai-test.md).

Two examples from the demo (the people named are fictional):

- **"Can Rowan Vale review Imara Castell's paper?"** The usual check says yes: they never wrote together, work at different institutions and declared nothing. Fair Reviewer says no: both wrote with Harlan Moss and Wren Adair, and they are two of four reviewers who scored each other's papers 9.4 while everyone else gave 4.0.
- **"Which first-round assignments have a conflict nobody declared?"** The usual check finds none, because it only knows declarations. Fair Reviewer finds 27 of 108 slots with a blocking conflict plus 6 hidden links, the same answer every time, and reassigns them all.

In Fair Reviewer the graph decides and the AI only explains: the assistant can call graph tools and nothing else, and every fact it cites is re-checked with Cypher.

---

## Contents

- [Try it in 60 seconds](#try-it-in-60-seconds)
- [Use your own committee](#use-your-own-committee)
- [The problem](#the-problem)
- [What it does](#what-it-does)
- [How it uses Relate](#how-it-uses-relate)
- [The graph model](#the-graph-model)
- [The rules, as Cypher](#the-rules-as-cypher)
- [The AI assistant: grounded by construction](#the-ai-assistant-grounded-by-construction)
- [Use the graph outside the app (CLI, Python, MCP)](#use-the-graph-outside-the-app-cli-python-mcp)
- [Run it yourself](#run-it-yourself)
- [Data: what is real and what is synthetic](#data-what-is-real-and-what-is-synthetic)
- [Architecture and security](#architecture-and-security)
- [Repository layout](#repository-layout)
- [Limitations](#limitations)
- [Credits](#credits)

---

## Try it in 60 seconds

Works in Chrome, Edge, Firefox and Safari. Nothing to install, no login. The dashboard has a **Demo / Your committee** switch at the top; the demo is the default, and a short pop-up explains each mode the first time you see it. The dashboard opens on the **Overview**: what needs attention, with the numbers, and a short "try these in order" path. Every demo screen carries a note that the publication links are real and the conference behaviour is simulated.

1. Open the **[landing page](https://fair-reviewer.nirvik.workers.dev)** and click **Explore the live demo**. The graph (7,174 nodes, 23,097 relationships) loads into Relate in your tab in a few seconds, and you land on the **[Overview](https://fair-reviewer.nirvik.workers.dev/app)**: the ring, 27 conflicted slots resolved to 0, and 48 co-author conflicts nobody reported.
2. **[Ring alert](https://fair-reviewer.nirvik.workers.dev/app/ring)**: four reviewers who never wrote together bid on each other's papers and scored them 9.4 on average, while independent reviewers gave the same papers 4.0.
3. **[Conflicts](https://fair-reviewer.nirvik.workers.dev/app/conflicts)**: open any row to see the path in the graph, the publications behind it and the Cypher that found it.
4. **[Assignment](https://fair-reviewer.nirvik.workers.dev/app/assign/S-05)**: compare "Expertise matching alone" with "Fair Reviewer assigns", and see the strong matches kept off the paper and why. Click **Approve this assignment**, then **View it** to see the decision in the **Audit log**, linked to the paper and reviewers in the graph.
5. **[Ask the graph](https://fair-reviewer.nirvik.workers.dev/app/ask)**: click "Is there a collusion ring on the committee?". Green citation chips are facts the app re-checked against the graph with Cypher.
6. **[Cypher console](https://fair-reviewer.nirvik.workers.dev/app/query)**: run any of the app's queries yourself, as a table or a graph. It opens on `find-every-review-loop`, which finds the ring without naming anyone.
7. **[Your committee](https://fair-reviewer.nirvik.workers.dev/app/setup)**: click **Try the sample files**. Eight real 2025 recommender-systems papers and 24 real reviewers become a graph in a few seconds, and every screen above now shows that committee.

The **[brief for judges](https://fair-reviewer.nirvik.workers.dev/judges)** covers the pitch, the use case, how it uses Relate, where data lives and how it is secured, with diagrams.

Prefer the terminal? The same graph ships as one Relate file:

```bash
pip install relate-db==1.6.0
python scripts/verify.py        # runs the app's queries against data/conference.rl
```

```text
graph: 76 reviewers, 36 submissions, 4216 real publications, 1963 real researchers
  conflict-author                 16 rows,   16 reviewer-paper pairs
  conflict-coauthor              124 rows,   87 reviewer-paper pairs
  conflict-institution           761 rows,  425 reviewer-paper pairs
  conflict-shared-coauthors      624 rows,  385 reviewer-paper pairs
  conflict-declared               70 rows,   50 reviewer-paper pairs
conflicted reviewer-paper pairs: 709; not in any declared list: 659
round-one assignments (topic matching + declared conflicts): 108; with a conflict the declarations missed: 33 (19 direct, 14 hidden ties only)
cycles of FAVORED edges: 7; rings (cycles merged by shared members): 1
  ring of 4: Rowan Vale -> Imara Castell -> Teodor Lind -> Sana Okoro -> Rowan Vale (papers S-34, S-35, S-36, S-33)
  S-33: ring avg 9.5 vs others 4.0
  ...
all checks passed
```

## Use your own committee

For a real conference, journal or grant committee: switch to **Your committee** (or open [/app/setup](https://fair-reviewer.nirvik.workers.dev/app/setup)), add two CSV files and click **Build the graph**. Fair Reviewer looks up everyone's publications on OpenAlex from your browser, builds the graph in the tab with the same format and loader as the demo, and runs the same Cypher rules, screens, AI tools and exports.

![Your committee](docs/img/own-data.png)

| File | Columns | Notes |
|---|---|---|
| `papers.csv` (required) | `paper_id, title, abstract, author_ids` | Author ids are ORCID iDs or OpenAlex author ids, separated by `;`. The abstract is optional and only used in the browser for topic matching. |
| `reviewers.csv` (required) | `reviewer_id, name, declared_conflicts` | `reviewer_id` is an ORCID iD or OpenAlex id. `declared_conflicts` (optional) lists the people each reviewer declared. |
| `pairs.csv` (optional) | `reviewer_id, paper_id, bid, assigned, score, affinity` | Anything you already know per pair. `assigned` adds the "current vs. Fair Reviewer" comparison; `bid` plus `score` enable the ring check; `affinity` replaces the built-in topic match with your system's score (for example TPMS or OpenReview affinities). |

Header names are matched loosely (`Paper ID`, `paper_id` and `id` all work), files saved from Excel or Google Sheets work, and bids accept OpenReview's words (Very High … Very Low). Templates and the sample files ([`app/public/samples/`](app/public/samples/), built by [`data/make_sample.py`](data/make_sample.py)) are on the page. **Try the sample files** runs the live OpenAlex lookups like any upload; if the visitor's network has used up OpenAlex's free daily allowance, it loads the same sample as built earlier by the same code (`npm run sample-snapshot`, [`scripts/sample-snapshot.ts`](scripts/sample-snapshot.ts)) and says so, so the sample always works.

**Where your data goes.** The files are parsed in the browser and never uploaded. Only ORCID iDs and OpenAlex ids are sent, to `api.openalex.org`. Topic matching uses TF-IDF vectors computed in the browser, so no paper text goes to an AI service. The built graph is kept in this browser's IndexedDB so it survives a reload; **Save committee file** downloads it and **Remove my data** deletes it. Ask the graph is the one exception: your question and the facts it looks up are sent to Workers AI (not stored), or to the provider of your own key if you set one in **Settings**, under a separate system prompt for real committees.

**Where the files come from.** The page is served by the Worker on workers.dev. Some networks reach workers.dev through a distant Cloudflare location: in tests from Indian ISPs (Airtel, Jio), requests went to Paris, Singapore or Newark and some timed out, while the same networks reached Cloudflare Pages in their own city. So the build is also deployed, without the page, to a Pages project (`fair-reviewer-assets.pages.dev`), and the page loads its code, styles, the demo graph and the engine from there. If that copy fails, or has not started the app after 8 seconds, the page loads the same files from workers.dev ([`app/asset-host.ts`](app/asset-host.ts)). The Relate engine (9.5 MB of WebAssembly, 3.5 MB gzipped) comes as nine parts that are retried on their own and cached for a year; if they are slow, the same file is also fetched from the `@relate/relate-wasm` npm package on jsDelivr and used only if its SHA-256 matches this build. No data is sent with any of these files.

**Limits.** 300 papers, 300 reviewers and 400 different people per committee without an OpenAlex key, because each person costs one OpenAlex request and keyless use shares a daily budget per network. A free OpenAlex API key, entered on the page and sent only to OpenAlex, raises the limit to 1,500 people. Each person's publications from the last 8 years are read, up to 200. Ids OpenAlex does not know are listed after the build: unknown reviewers are left out, and conflicts with unknown authors cannot be checked.

## The problem

- **Collusion rings are real.** Michael Littman described groups of computer scientists who secretly agree to get assigned to each other's papers and review them favourably ([Communications of the ACM, 2021](https://cacm.acm.org/opinion/collusion-rings-threaten-the-integrity-of-computer-science-research/)).
- **Text matching can be gamed.** Jecmen et al. showed that colluders can manipulate the text-matching step of automated reviewer assignment by copying keywords ([CMU-CS-24-112](http://reports-archive.adm.cs.cmu.edu/anon/anon/2024/CMU-CS-24-112.pdf), [arXiv 2412.06606](https://arxiv.org/html/2412.06606v1)). In one bidding dataset, undetected colluders were assigned up to 30% of the other colluders' papers ([arXiv 2402.07860](https://arxiv.org/html/2402.07860v2)).
- **Conflict checks trust declarations and look one step away.** OpenReview's conflict detection uses profile relations and institution domains that people enter themselves ([OpenReview](https://openreview.net/about), [ICML 2026 policy](https://icml.cc/Conferences/2026/ConflictOfInterestDefinitions)). A reviewer who never lists a collaborator, or who is tied to an author only through two shared co-authors, passes.

None of this can be answered by asking a chatbot: it means reading the publication history of hundreds of people and following chains between them, completely and repeatably. That is a graph query.

**Who it is for:** whoever assigns reviewers: program chairs and area chairs of conferences, journal editors, grant-panel organisers, thesis and award committees. The same graph pattern fits any panel that scores people's work; each new setting needs only its data and its conflict rules. It also exports a conflict list that a chair can upload to OpenReview, which accepts custom conflicts ([docs](https://docs.openreview.net/how-to-guides/paper-matching-and-assignment/how-to-create-your-own-conflict-policy)).

## What it does

The site has three parts: a short landing page (`/`), the dashboard (`/app`) and a brief for judges (`/judges`). The dashboard shows either the demo or your own committee; the numbers below are the demo's.

| Dashboard screen | What you see |
|---|---|
| **Overview** (home) | "Needs your attention" with the key number for each: the ring's score gap, conflicted slots before and after, and the co-author conflicts nobody reported, each one click from its proof. Direct conflicts and hidden links counted apart, a six-step clickable path for first-time visitors that ends at the audit log, and the usual way vs. Fair Reviewer's proposal. |
| **Ask the graph** | The question box and suggested questions, labelled by task. The assistant (gpt-oss-120b on Cloudflare Workers AI, or your own OpenAI, Anthropic, Gemini or OpenRouter key via **Settings**) can only learn facts through graph tools and must cite them; every citation is re-checked. Beside it: why the usual check and an AI given the data fall short, each with an example you can ask in one click. |
| **Conflicts** | All 2,736 reviewer-paper pairs checked with five rules. Filter by rule or "nobody declared it", a reviewer-by-paper conflict map, and an evidence panel per conflict: plain sentences, the subgraph, the publications (linked to OpenAlex) and the exact Cypher. A policy panel changes the windows (co-authored within N years, same institution within N years, at least K shared co-authors) and re-runs every rule live. |
| **Assignment** | Three reviewers per paper, at most four papers per reviewer, best topic match first, no conflicts. For each paper: who topic matching alone would pick (with their conflicts), who Fair Reviewer assigns and why, and the strong matches that were kept off. CSV export of the assignment and of all conflicts. |
| **Add a real researcher** | Search anyone on OpenAlex, write their real 2019-2026 publications into the graph, embed their profile with Workers AI, and see their conflicts with the 36 papers seconds later. |
| **Ring alert** | The ring as a graph, plus four independent signals: the score gap, where the members' bids went, hidden links between members, and every cycle. "Flag for human review" records a decision. |
| **Cypher console** | Every query behind the app, editable with highlighting, with table and graph views, plus a log of every query the app has run. It opens on a query that finds every review loop from any reviewer, so the ring is discovered, not looked up. A query that would change the graph asks first. |
| **Audit log** | Decisions and AI runs, stored in the same graph and linked to the people and papers they touched, each link one click from that paper or person. Exportable as JSON. The demo and your own committee keep separate logs. |
| **Your committee** | Upload papers and reviewers as CSV, or try the sample files; see [Use your own committee](#use-your-own-committee). |

![Evidence for a conflict](docs/img/evidence.png)

![Ring alert](docs/img/ring.png)

![Assignment](docs/img/assign.png)

<details>
<summary>More screenshots: landing page, the two explainer pop-ups, the sample committee, the demo overview, conflicts list, Cypher console, brief for judges</summary>

![Landing page](docs/img/landing.png)

![Demo explainer](docs/img/guide-demo.png)

![Your committee explainer](docs/img/guide-own.png)

![The sample committee's overview](docs/img/own-overview.png)

![Overview of the demo](docs/img/overview.png)

![Conflicts](docs/img/conflicts.png)

![Cypher console](docs/img/cypher-console.png)

![Brief for judges](docs/img/judges.png)

</details>

### Design

The landing page opens with a five-step animated story (a made-up author, reviewer and two shared co-authors) that shows how a hidden conflict slips past the usual check, and a short "What is peer review?" section for visitors new to academic publishing. The judges brief has a twelve-term glossary.

Light, neutral and quiet, so the evidence stands out. Colour is used only for meaning: red for a blocking conflict, amber for a hidden link, violet for the ring, green for confirmed. Built with [shadcn/ui](https://ui.shadcn.com/)'s neutral design tokens on Tailwind CSS v4, the [Geist](https://vercel.com/font) typefaces, [Motion](https://motion.dev/) for small entrance and count-up animations (off when the visitor prefers reduced motion), [Lucide](https://lucide.dev/) icons and [Cytoscape.js](https://js.cytoscape.org/) for the graphs. Every page works at phone width.

## How it uses Relate

| Need | Relate feature used | Where |
|---|---|---|
| A database inside a browser tab, so confidential reviewing data never leaves the chair's machine | `@relate/relate-wasm` in a dedicated Web Worker | [`app/src/graph/db.worker.ts`](app/src/graph/db.worker.ts) |
| One portable artifact anyone can open | Single-file `.rl` store written from Python | [`data/make_store.py`](data/make_store.py), [`data/conference.rl`](data/conference.rl) |
| Conflict rules | Cypher graph patterns with parameters for the policy windows | [`queries/conflicts.cypher`](queries/conflicts.cypher) |
| Hidden links | Two-hop patterns with `collect(DISTINCT ...)` and `NOT EXISTS { ... }` subqueries | `conflict-shared-coauthors` |
| Collusion rings | Quantified path pattern returning to its start: `(a)-[:FAVORED]->{2,6}(a)` | [`queries/rings.cypher`](queries/rings.cypher) |
| Derived edges | `MERGE` of `FAVORED` edges from bids and reviews when the graph loads | [`queries/derive.cypher`](queries/derive.cypher) |
| Expertise matching | `vector()` properties, `CREATE VECTOR INDEX`, `SEARCH ... IN (VECTOR INDEX ...)`, `vector.similarity.cosine` | [`queries/matching.cypher`](queries/matching.cypher) |
| Name lookup for the AI | `CREATE FULLTEXT INDEX` and full-text `SEARCH` | [`queries/schema.cypher`](queries/schema.cypher), [`app/src/agent/tools.ts`](app/src/agent/tools.ts) |
| How two people are connected | `SHORTEST 1` path selector over `COAUTHOR|AFFILIATED` | `connection-path` |
| Accountability | The audit ledger is written into the same graph (`Decision`, `AgentRun`, `ToolCall`, `Evidence` nodes) | [`app/src/ledger/ledger.ts`](app/src/ledger/ledger.ts) |
| Agents outside the app | `relate serve --mcp stdio` over the same `.rl` file | [below](#use-the-graph-outside-the-app-cli-python-mcp) |

The browser and Python load the same JSON with the same statements, and both the app and `scripts/verify.py` run the same `queries/*.cypher` files, so the numbers match everywhere.

## The graph model

```mermaid
graph LR
  P((Person)) -- AUTHORED --> W[Work]
  P -- "COAUTHOR {count, firstYear, lastYear, works}" --- P
  P -- "AFFILIATED {firstYear, lastYear}" --> I[Institution]
  P -- "EXPERT_IN {works}" --> T[Topic]
  P -- SUBMITTED --> S[Submission]
  S -- "ABOUT {score}" --> T
  P -- "BID {level}" --> S
  P -- "REVIEWED {score, confidence}" --> S
  P -- DECLARED_CONFLICT --- P
  P -- "FAVORED {submission, score} (derived)" --> P
```

`Person` nodes get the extra labels `Reviewer` and `Author`. Reviewers carry an `expertise` vector (384 dimensions) and submissions an `embedding`. `COAUTHOR` is materialised from shared publications so a hop is one relationship; the publication ids stay on the edge as evidence. The [brief for judges](https://fair-reviewer.nirvik.workers.dev/judges#relate) draws this model as a diagram.

## The rules, as Cypher

The chair sets the windows; the defaults follow common conference policies (co-authors within 5 years, same institution within 3).

```cypher
// Rule B: the reviewer co-wrote a paper with a submission author since $coauthorSince.
MATCH (r:Reviewer)-[c:COAUTHOR]-(a:Person)-[:SUBMITTED]->(s:Submission)
WHERE r <> a AND c.lastYear >= $coauthorSince AND NOT (r)-[:SUBMITTED]->(s)
RETURN r.id AS reviewer, s.id AS submission, 'COAUTHOR' AS rule, a.id AS author, c.works AS works
```

```cypher
// Rule D, the hidden link: never co-authors, but at least $minShared shared co-authors.
MATCH (r:Reviewer)-[c1:COAUTHOR]-(m:Person)-[c2:COAUTHOR]-(a:Person)-[:SUBMITTED]->(s:Submission)
WHERE r <> a AND m <> r AND m <> a
  AND c1.lastYear >= $sharedSince AND c2.lastYear >= $sharedSince
  AND NOT EXISTS { MATCH (r)-[c:COAUTHOR]-(a) WHERE c.lastYear >= $coauthorSince }
WITH r, s, a, collect(DISTINCT m.id) AS via
WHERE size(via) >= $minShared
RETURN r.id AS reviewer, s.id AS submission, a.id AS author, via
```

```cypher
// The ring: reviewer r bid eagerly on a's paper and scored it 8+ (a FAVORED edge),
// and the favours close into a loop.
MATCH p = (a:Reviewer)-[:FAVORED]->{2,6}(a)
WITH p, [n IN nodes(p) | n.id][0..-1] AS members
WHERE ALL(i IN range(0, size(members) - 1)
          WHERE NONE(j IN range(i + 1, size(members) - 1) WHERE members[i] = members[j]))
RETURN members, [f IN relationships(p) | f.submission] AS papers
```

All rules: [`queries/conflicts.cypher`](queries/conflicts.cypher). The ring's supporting signals (score gap, bid focus, hidden links between members): [`queries/rings.cypher`](queries/rings.cypher).

## The AI assistant: grounded by construction

The assistant is meant to make the graph easier to question, not to replace it. Three design choices keep it honest:

1. **It walks the graph instead of guessing.** The model gets eight tools that run in the browser against the local graph: `find_entity`, `next_hops` (one real step from a node, the "graph-walking cursor" pattern), `check_conflict`, `reviewer_overview` (one reviewer against every paper, so "which papers can X review?" gets a complete answer), `connection_path`, `suggest_reviewers`, `ring_report` and `paper_overview`. It never writes Cypher and never sees the whole graph, so it can only talk about relationships that exist.
2. **Every fact has an evidence id, and every id is re-checked.** Each fact a tool returns carries an id like `E7` plus a Cypher re-check. The model must cite ids; after it answers, the app re-runs the re-check for each citation. Confirmed citations turn green, anything else red.
3. **Everything is recorded.** Each run is written into the graph: the question, every tool call, the nodes each call touched, and the cited evidence. "What did the AI look at before it said that?" is a graph query on the Audit page.

![Ask the graph](docs/img/ask.png)

The model is `@cf/openai/gpt-oss-120b` on Cloudflare Workers AI (`@cf/zai-org/glm-4.7-flash` as fallback). A typical question takes 2 to 6 seconds and costs about $0.001.

**Use your own AI key.** **Settings** in the dashboard header switches Ask the graph to your own OpenAI, Anthropic, Google Gemini or OpenRouter key. **Check key** lists the models the key can use; pick one that supports tool calls. The browser then calls the provider directly ([`app/src/agent/providers.ts`](app/src/agent/providers.ts)) with the same system prompt and the same eight tools as the hosted model ([`shared/agent-spec.ts`](shared/agent-spec.ts)), and the tools still run against the graph in your tab, so citations are re-checked the same way. The key is kept in the tab (or on the device, if you tick **Remember**), is sent only to that provider, and never reaches Fair Reviewer's server; usage is billed to your account and is not limited by the daily $5 cap. Gemini calls are sent with `store: false`.

## Use the graph outside the app (CLI, Python, MCP)

`data/conference.rl` is the whole demo graph in one Relate file.

**Python**

```python
import relate  # pip install relate-db==1.6.0

with relate.connect("data/conference.rl", read_only=True) as db:
    rows = db.execute("""
        MATCH p = (a:Reviewer)-[:FAVORED]->{4}(a)
        RETURN [n IN nodes(p) | n.name] AS ring LIMIT 1
    """).fetchall()
    print(rows[0]["ring"])
```

**Relate CLI** ([install](https://relatedb.ai/docs/get-started/install/))

```bash
relate --database data/conference.rl --read-only --mode table \
  "MATCH (r:Reviewer)-[c:COAUTHOR]-(a:Author) WHERE c.lastYear >= 2022
   RETURN r.name AS reviewer, a.name AS author, c.count AS papers ORDER BY papers DESC LIMIT 10"
```

**Your own AI agent over MCP** (Claude, Kiro, Cursor and other MCP hosts)

```bash
relate serve --mcp stdio --database data/conference.rl --read-only
```

```json
{
  "mcpServers": {
    "fair-reviewer": {
      "command": "relate",
      "args": ["serve", "--mcp", "stdio", "--database", "/absolute/path/to/Fair-Reviewer/data/conference.rl", "--read-only"]
    }
  }
}
```

Then ask your agent, for example: "Using the fair-reviewer graph, which reviewers share two or more co-authors with the authors of S-12?"

> The CLI and MCP commands follow the official Relate documentation. The Python path and `scripts/verify.py` were run against this exact file while building the project.

## Run it yourself

Requirements: Node.js 20+, and Python 3.10+ only if you rebuild the data.

```bash
git clone https://github.com/nirvikpatel/Fair-Reviewer.git
cd Fair-Reviewer
npm ci

# The app with the graph, without the AI and live-lookup API:
npm run dev                         # http://localhost:5173

# Everything, as it runs on Cloudflare (Worker + static assets):
cp .dev.vars.example .dev.vars      # then set AGENT_SECRET to 32+ random characters
npm run build
npx wrangler dev                    # http://localhost:8787 (the AI needs `npx wrangler login`)
```

**Deploy your own copy to Cloudflare**

```bash
npx wrangler login
python3 -c "import secrets; print(secrets.token_urlsafe(36), end='')" | npx wrangler secret put AGENT_SECRET   # required
FR_ASSET_ORIGIN= npm run build && npx wrangler deploy   # page and files from the Worker only
# This repo's `npm run deploy` also puts the files on its Pages project first (scripts/pages-assets.mjs).
# For your own Pages copy: create a project, set FR_ASSET_ORIGIN=https://<project>.pages.dev
# and change the project name in package.json's deploy:assets.
# The build keeps earlier builds' code files for 7 days (scripts/assets-history.mjs),
# so a tab opened before a deploy keeps working; a tab that still misses a file reloads itself.
npx wrangler secret put OPENALEX_API_KEY        # optional: server-side, cached OpenAlex lookups
```

**Rebuild the dataset**

```bash
python -m venv .venv && . .venv/bin/activate
pip install -r data/requirements.txt
export CLOUDFLARE_ACCOUNT_ID=... CLOUDFLARE_API_TOKEN=...   # Workers AI, for the embeddings
export OPENALEX_API_KEY=...                                 # optional; works without a key
npm run data      # build_dataset.py -> make_store.py -> verify.py
```

A rebuild makes about 200 OpenAlex list requests (about $0.02, inside the free no-key allowance) and caches every response in `data/.cache/`, so later runs are offline. OpenAlex keeps updating its records, so a fresh rebuild can differ slightly from the committed graph; the seed (`2027`) keeps the synthetic layer stable.

## Data: what is real and what is synthetic

| Real, from [OpenAlex](https://openalex.org) (CC0) | Synthetic, labelled `synthetic: true` |
|---|---|
| 32 recent (2025) papers in the topic "Advanced Graph Neural Networks" (T11273), used as stand-in submissions | The conference, GraphLearn 2027 |
| Their authors and a 72-person committee drawn from the most active authors in the topic | Reviewer bids (which papers they asked for), the first assignment and its review scores |
| 4,216 publications (2019-2026) of these people, giving co-authorship, institutions and topics. Author records that are really organisations (for example "Association for Computational Linguistics 2026") are skipped | "Declared conflict" lists (about half of each reviewer's recent co-authors) |
| | The collusion ring: four fictional reviewers, two fictional shared co-authors, five fictional institutions and four fictional papers |

Real conferences never publish bids, scores or declarations, so those are simulated. **The ring is made only of fictional people**, and `scripts/verify.py` fails if any real person ever appears in a ring. A conflict of interest is a relationship, not misconduct; the app says so wherever it shows one.

## Architecture and security

```mermaid
flowchart LR
  subgraph Browser
    UI[React app] <--> W[Web Worker: Relate WASM<br/>7,174 nodes in memory]
    UI -- tool calls run locally --> W
  end
  UI -- "/api/agent (question + small tool results)" --> CF
  UI -- "OpenAlex lookups (direct, or via /api/openalex with a key)" --> OA[(OpenAlex)]
  subgraph Cloudflare
    CF[Worker: validation, rate limits] --> DO[(Durable Object:<br/>daily budget guard)]
    CF --> AI[Workers AI<br/>gpt-oss-120b, bge-small]
    A[Static assets: app, WASM, graph]
  end
```

- **Data stays local.** The graph and every query run in the browser. The AI receives only the question and the compact tool results it asks for.
- **Hard $5/day AI cap.** A Durable Object reserves the worst-case cost of each model call before it runs (input bytes as an upper bound on tokens, plus `max_tokens`) and settles it with the real cost Workers AI reports. A call that could cross the cap (minus a 5% margin) is refused, so the cap holds even under concurrent requests. The configured value cannot exceed $5.
- **No single visitor can drain it.** Each visitor (a keyed hash of the IP, IPv6 grouped by /64, never the raw address) gets a daily dollar allowance ($0.30 by default) and a call limit, plus per-minute rate limits.
- **Not a free chatbot.** The Worker fixes the system prompt and tool list, and it signs every assistant turn it returns (HMAC-SHA256). The browser can replay the model's real turns for follow-up questions but cannot write its own, tool results must be JSON objects, and sizes, tool names and tool rounds are capped. Cross-origin requests are refused and errors never echo internals.
- **Prompt-injection aware.** Paper titles and names come from outside data, so the system prompt tells the model to treat tool output as data, and every claim is re-checked against the graph anyway.
- **Strict browser headers.** Content-Security-Policy allows scripts only from the site itself and its own Pages copy (`'wasm-unsafe-eval'` for the engine; the one inline script, the file loader, is allowed by its SHA-256; no third parties), plus HSTS, `X-Frame-Options: DENY`, `nosniff` and a restrictive Permissions-Policy ([`app/public/_headers`](app/public/_headers)).
- **Secrets stay server-side.** The OpenAlex key, if set, is a Worker secret; CSV exports guard against spreadsheet formula injection.

## Repository layout

```text
app/                 React + Vite front end
  src/graph/         Relate worker, loader, analysis, evidence paths
  src/agent/         the AI tools, agent loop, and own-key providers and settings
  src/ledger/        the audit ledger, written into the graph
  src/pages/         the landing page and the brief for judges
  src/dashboard/     Overview, Conflicts, Assign, Ring, Ask, Query (Cypher console), Audit
  src/components/    UI kit, evidence panel, graph and diagram components
  src/content/       headline numbers and links used before the graph loads
  src/own/           "Your committee": CSV parsing, the in-browser OpenAlex graph builder, IndexedDB storage
  public/samples/    the sample committee for "Your committee"
  public/data/       graphlearn-2027.json, the graph the browser loads
worker/src/          Cloudflare Worker: API, budget guard, validation, OpenAlex proxy
shared/              the assistant's system prompts and tool definitions (Worker and browser)
queries/             every Cypher query, shared by the app and scripts/verify.py
data/                dataset builder (OpenAlex + synthetic layer), conference.rl
scripts/verify.py    end-to-end check of the graph with the app's own queries
docs/                screenshots, the demo video script, and how the AI comparison was tested (ai-test.md)
wrangler.jsonc       Cloudflare config: assets, AI, Durable Object, rate limits, budget
```

## Limitations

- **Name disambiguation.** OpenAlex sometimes merges two people with the same name or splits one person in two. Profiles with more than 1,500 works were kept off the committee for that reason, and every flag links to its publications so a chair can check it.
- **Affiliations lag.** Same-institution conflicts come from publication affiliations, which can trail a move by a year.
- **Signals, not verdicts.** A ring alert asks for human review. The planted ring shows the pattern; a real ring may be looser, which is why the app shows four separate signals.
- **Live-added reviewers** get hidden links only through people already in the graph.
- **Your committee needs ids, not names.** ORCID iDs or OpenAlex ids avoid matching the wrong person, at the cost of a little preparation. The built-in topic match for your committee is word-based (TF-IDF), cruder than the demo's neural embeddings; upload your own `affinity` scores for better matching.
- **Size.** Relate holds the graph in memory; a few hundred thousand nodes is comfortable in a browser tab. A full NeurIPS-scale committee would run from the `.rl` file on a laptop instead.
- **Live lookups without a key** go straight from the visitor's browser to OpenAlex and use their own free allowance (about 100 searches a day). With `OPENALEX_API_KEY` set, they go through the Worker's cached proxy instead (60 lookups per visitor per day).

## Credits

- [Relate by Neo4j](https://relatedb.ai), the embedded graph database this is built on.
- Publication data from [OpenAlex](https://openalex.org) (CC0). Thanks to OurResearch.
- Embeddings and the language model run on [Cloudflare Workers AI](https://developers.cloudflare.com/workers-ai/).
- Graph drawing with [Cytoscape.js](https://js.cytoscape.org/), icons from [Lucide](https://lucide.dev/), design tokens from [shadcn/ui](https://ui.shadcn.com/), the [Geist](https://vercel.com/font) typefaces (SIL Open Font License) and animation with [Motion](https://motion.dev/).
- The problem framing draws on Littman (2021) and Jecmen et al. (2024), cited above.

Licensed under Apache-2.0. See [LICENSE](LICENSE).
