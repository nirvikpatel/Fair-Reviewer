<p align="center">
  <img src="docs/banner.png" alt="Fair Reviewer: uncover hidden conflicts in peer review. Built with Relate by Neo4j." width="100%">
</p>

<h1 align="center">Fair Reviewer</h1>

<p align="center"><b>Find hidden reviewer conflicts and collusion rings in academic peer review,<br>with a Relate graph that runs in your browser.</b></p>

<p align="center">
  <a href="https://fair-reviewer.nirvik.workers.dev"><img alt="Live demo" src="https://img.shields.io/badge/Live_demo-open-6d28d9?style=for-the-badge&amp;logo=data%3Aimage%2Fsvg%2Bxml%3Bbase64%2CPHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCIgZmlsbD0ibm9uZSIgc3Ryb2tlPSJ3aGl0ZSIgc3Ryb2tlLXdpZHRoPSIyIiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiPjxjaXJjbGUgY3g9IjEyIiBjeT0iMTIiIHI9IjEwIi8%2BPHBhdGggZD0iTTEyIDJhMTQuNSAxNC41IDAgMCAwIDAgMjAgMTQuNSAxNC41IDAgMCAwIDAtMjAiLz48cGF0aCBkPSJNMiAxMmgyMCIvPjwvc3ZnPg%3D%3D&amp;logoColor=white"></a>
  <a href="https://youtu.be/BoGOf3bhuoA"><img alt="Demo video (2 min)" src="https://img.shields.io/badge/Demo_video-2_min-dc2626?style=for-the-badge&amp;logo=youtube&amp;logoColor=white"></a>
  <a href="https://fair-reviewer.nirvik.workers.dev/app"><img alt="Dashboard" src="https://img.shields.io/badge/Dashboard-try_it-3f3f46?style=for-the-badge&amp;logo=data%3Aimage%2Fsvg%2Bxml%3Bbase64%2CPHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCIgZmlsbD0ibm9uZSIgc3Ryb2tlPSJ3aGl0ZSIgc3Ryb2tlLXdpZHRoPSIyIiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiPjxyZWN0IHdpZHRoPSI3IiBoZWlnaHQ9IjkiIHg9IjMiIHk9IjMiIHJ4PSIxIi8%2BPHJlY3Qgd2lkdGg9IjciIGhlaWdodD0iNSIgeD0iMTQiIHk9IjMiIHJ4PSIxIi8%2BPHJlY3Qgd2lkdGg9IjciIGhlaWdodD0iOSIgeD0iMTQiIHk9IjEyIiByeD0iMSIvPjxyZWN0IHdpZHRoPSI3IiBoZWlnaHQ9IjUiIHg9IjMiIHk9IjE2IiByeD0iMSIvPjwvc3ZnPg%3D%3D&amp;logoColor=white"></a>
  <a href="https://fair-reviewer.nirvik.workers.dev/judges"><img alt="Brief for judges" src="https://img.shields.io/badge/Brief_for_judges-read-3f3f46?style=for-the-badge&amp;logo=data%3Aimage%2Fsvg%2Bxml%3Bbase64%2CPHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCIgZmlsbD0ibm9uZSIgc3Ryb2tlPSJ3aGl0ZSIgc3Ryb2tlLXdpZHRoPSIyIiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiPjxwYXRoIGQ9Ik0xNSAySDZhMiAyIDAgMCAwLTIgMnYxNmEyIDIgMCAwIDAgMiAyaDEyYTIgMiAwIDAgMCAyLTJWN1oiLz48cGF0aCBkPSJNMTQgMnY0YTIgMiAwIDAgMCAyIDJoNCIvPjxwYXRoIGQ9Ik0xMCA5SDgiLz48cGF0aCBkPSJNMTYgMTNIOCIvPjxwYXRoIGQ9Ik0xNiAxN0g4Ii8%2BPC9zdmc%2B&amp;logoColor=white"></a>
</p>

<p align="center">
  <a href="https://relatedb.ai"><img alt="Built on Relate by Neo4j" src="https://img.shields.io/badge/Built_on-Relate_by_Neo4j-018bff?style=flat-square&amp;logo=neo4j&amp;logoColor=white"></a>
  <a href="#how-it-uses-relate"><img alt="Relate mode: single file" src="https://img.shields.io/badge/Relate_mode-single_file-15803d?style=flat-square&amp;logo=data%3Aimage%2Fsvg%2Bxml%3Bbase64%2CPHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCIgZmlsbD0ibm9uZSIgc3Ryb2tlPSJ3aGl0ZSIgc3Ryb2tlLXdpZHRoPSIyIiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiPjxlbGxpcHNlIGN4PSIxMiIgY3k9IjUiIHJ4PSI5IiByeT0iMyIvPjxwYXRoIGQ9Ik0zIDVWMTlBOSAzIDAgMCAwIDIxIDE5VjUiLz48cGF0aCBkPSJNMyAxMkE5IDMgMCAwIDAgMjEgMTIiLz48L3N2Zz4%3D&amp;logoColor=white"></a>
  <a href="https://relate.devpost.com/"><img alt="Relate by Neo4j Hackathon 2026" src="https://img.shields.io/badge/Relate_by_Neo4j-Hackathon_2026-525252?style=flat-square&amp;logo=devpost&amp;logoColor=white"></a>
  <a href="LICENSE"><img alt="License: Apache 2.0" src="https://img.shields.io/badge/License-Apache_2.0-737373?style=flat-square&amp;logo=apache&amp;logoColor=white"></a>
</p>

<p align="center">No sign-up and nothing to install: open the live demo, and the whole graph (7,174 nodes, 23,097 relationships) loads into Relate inside your browser tab in a few seconds.</p>

---

## Use case

**Who it is for.** Conference program chairs, journal editors and grant panels: the people who decide which researchers review which papers.

**The problem.** A fair review needs a reviewer with no ties to the author. Today's conflict checks mostly trust what reviewers report about themselves, and they only look one step away. Three kinds of conflict get through:

```mermaid
flowchart TB
  subgraph one["1. A co-author nobody reported"]
    direction LR
    R1(["Reviewer"]) ---|"wrote a paper together in 2024"| A1(["Author"])
  end
  subgraph two["2. A hidden link"]
    direction LR
    R2(["Reviewer"]) --- X(["Co-author X"]) --- A2(["Author"])
    R2 --- Y(["Co-author Y"]) --- A2
  end
  subgraph three["3. A review ring"]
    direction LR
    RA(["Reviewer A"]) -->|"scored 10"| RB(["Reviewer B"])
    RB -->|"scored 9"| RC(["Reviewer C"])
    RC -->|"scored 9"| RD(["Reviewer D"])
    RD -->|"scored 9"| RA
  end
  one ~~~ two ~~~ three
  classDef red fill:#fef2f2,stroke:#dc2626,color:#111
  classDef amber fill:#fffbeb,stroke:#d97706,color:#111
  classDef violet fill:#f5f3ff,stroke:#7c3aed,color:#111
  style one fill:#fafafa,stroke:#d4d4d4
  style two fill:#fafafa,stroke:#d4d4d4
  style three fill:#fafafa,stroke:#d4d4d4
  class R1,A1 red
  class R2,A2,X,Y amber
  class RA,RB,RC,RD violet
```

1. **A co-author nobody reported.** People forget, or would rather not say.
2. **A hidden link.** The reviewer never wrote with the author, but both wrote papers with the same two people.
3. **A review ring.** A few reviewers ask for each other's papers and score them up. Every pair looks innocent; only the loop gives it away. Rings like this have been documented in computer science ([Littman, CACM 2021](https://cacm.acm.org/opinion/collusion-rings-threaten-the-integrity-of-computer-science-research/)).

Nobody can check this by hand. NeurIPS 2025 had 21,575 main-track submissions and 21,921 reviewers: about 473 million reviewer–paper pairs.

**The relationships that matter** are who wrote with whom (co-authorship, from publication records), who worked where and when (affiliations), and who asked for and scored whose paper (bids and review scores).

**What Fair Reviewer does.** It puts those relationships into a Relate graph and checks every reviewer against every paper by following the connections. Every finding opens the path, the publications behind it and the Cypher query that found it. Then it proposes a new assignment that keeps every conflict off, and the chair approves it paper by paper.

Results on the demo conference, GraphLearn 2027 (36 papers, 76 reviewers, 4,216 real publications from [OpenAlex](https://openalex.org)):

| | Result |
|---|---|
| Reviewer–paper pairs checked | 2,736 (every pair) |
| Co-author conflicts nobody reported | **48** |
| Review ring found | 4 reviewers who gave each other's papers **9.4** on average, while everyone else gave the same papers **4.0** |
| Reviewer slots with a conflict, usual assignment → Fair Reviewer | **27 of 108 → 0** |
| Expertise match retained | **99.5%** (average 0.880 → 0.876) |

The "usual assignment" is the common practice: match reviewers to papers by topic and skip only the conflicts reviewers reported. Chairs can run the same checks on their own committee from two CSV files (**Your committee** in the app).

## How it uses Relate

- **Mode:** single file. The persistent store is [`data/conference.rl`](data/conference.rl). The web app loads the same graph into Relate **in memory**, inside the browser, through Relate's WebAssembly build.
- **Why this mode:** Reviewing data is confidential, so the app runs Relate in the chair's own browser: nothing to install, and the committee's graph never goes to a server. The single file is the copy anyone can inspect: judges, scripts and AI agents open the exact same graph with Python, the CLI or MCP, and [`scripts/verify.py`](scripts/verify.py) reproduces the app's numbers from it.
- **What the graph models:** researchers, their publications, institutions and topics, the conference's papers, and the bids and review scores between reviewers and papers.

```mermaid
flowchart LR
  R(("Reviewer<br/>(a Person)"))
  A(("Author<br/>(a Person)"))
  C(("Shared co-author<br/>(a Person)"))
  W["Work<br/>a publication"]
  I["Institution"]
  S["Submission<br/>a paper sent to the conference"]
  T["Topic"]
  R -->|AUTHORED| W
  A -->|AUTHORED| W
  R ---|COAUTHOR| C
  C ---|COAUTHOR| A
  R -->|"AFFILIATED (years)"| I
  A -->|"AFFILIATED (years)"| I
  A -->|SUBMITTED| S
  R -->|"BID, REVIEWED (score)"| S
  R -->|"FAVORED (derived)"| A
  R -.-|DECLARED_CONFLICT| A
  R -->|EXPERT_IN| T
  S -->|ABOUT| T
```

The graph has 7,174 nodes (1,969 people, of them 76 reviewers and 125 authors; 4,224 publications; 793 institutions; 151 topics; 36 papers) and 23,097 relationships.

**What connects to what, and why it matters:**

| Relationship | Connects | What it tells the chair |
|---|---|---|
| `AUTHORED` | Person → Work | who wrote which publication (4,224 real ones) |
| `COAUTHOR` | Person — Person | who wrote together, how often and when, with the publications as evidence. One hop is a direct conflict; two hops through shared co-authors is a hidden link |
| `AFFILIATED` | Person → Institution | who worked where, from which year to which year |
| `SUBMITTED` | Author → Submission | who wrote each paper sent to the conference |
| `BID`, `REVIEWED` | Reviewer → Submission | which papers a reviewer asked for, and the score they gave |
| `FAVORED` (derived) | Reviewer → Author | the reviewer asked for that author's paper and scored it 8 or more. A loop of these is a review ring |
| `DECLARED_CONFLICT` | Reviewer → Person | the conflicts reviewers reported themselves: what the usual check relies on |
| `EXPERT_IN`, `ABOUT` | Person → Topic, Submission → Topic | shared research topics; reviewers also carry an expertise vector (384 dimensions) for matching |
| `ON`, `CALLED`, `TOUCHED` | Decision → Person or Submission; AgentRun → ToolCall → Person or Submission | the audit trail: which people and papers a chair's decision concerned, and what each AI tool call looked at |

`COAUTHOR` is built from shared publications so that one hop is one collaboration. `FAVORED` is derived with `MERGE` when the graph loads.

**Every check is a graph query.** The app, the Python check and the AI tools all run the same files in [`queries/`](queries/).

| What the chair needs to know | How Relate answers it |
|---|---|
| Did the reviewer write with an author recently? | `(reviewer)-[:COAUTHOR]-(author)-[:SUBMITTED]->(paper)`, inside a time window the chair sets |
| Is there a hidden link? | Two hops through shared co-authors, with `NOT EXISTS { ... }` to leave out direct co-authors |
| Did they work at the same place at the same time? | `AFFILIATED` edges with overlapping years |
| Is there a review ring? | A path that returns to where it started: `(a:Reviewer)-[:FAVORED]->{2,6}(a)` |
| How exactly are these two people connected? | `SHORTEST 1` path over `COAUTHOR` and `AFFILIATED` |
| Who are the best reviewers with no conflict? | Vector index on the expertise vectors, `SEARCH` and cosine similarity |
| Who is "Chuan De Zhou"? (for the AI) | Full-text index and `SEARCH` |
| Who approved what, and what did the AI look at? | Decisions and AI answers written back into the same graph |

The ring check is one pattern. It needs no starting person, so it finds rings nobody suspected:

```cypher
// FAVORED: the reviewer asked to review the other's paper and scored it 8 or more.
MATCH p = (a:Reviewer)-[:FAVORED]->{2,6}(a)
RETURN [n IN nodes(p) | n.name] AS loop
```

**Where everything runs.** The graph lives in the browser. The server never holds committee data; it only relays questions to the AI.

```mermaid
flowchart LR
  subgraph browser["The chair's browser"]
    UI["Dashboard"] <--> DB[("Relate, WebAssembly<br/>the graph, in memory")]
    DB -.->|"your own committee, kept on this device"| IDB[("IndexedDB")]
  end
  OA[("OpenAlex<br/>public publication records")] -->|"publications of each person"| UI
  UI -->|"question + the few facts it needs"| WK["Cloudflare Worker<br/>fixed prompt, $5 a day cap"]
  WK --> AI["Workers AI<br/>gpt-oss-120b"]
  F[("data/conference.rl<br/>the same graph, one file")] --- PY["Python, CLI, MCP<br/>scripts/verify.py"]
  style browser fill:#fafafa,stroke:#d4d4d4
```

**The graph decides; the AI explains.** "Ask the graph" answers questions in plain English, but the AI never sees the whole graph and never writes Cypher. It can only call eight graph tools that run in your browser, every fact a tool returns carries an evidence id, and the app re-runs the check behind each id the answer cites.

```mermaid
sequenceDiagram
  actor Chair
  participant App as App, in the browser
  participant G as Relate graph
  participant AI as AI model
  Chair->>App: Which papers can Chuan De Zhou review?
  App->>AI: the question and the list of graph tools
  AI->>App: call reviewer_overview("Chuan De Zhou")
  App->>G: Cypher
  G-->>App: facts with evidence ids E1, E2
  App->>AI: the facts
  AI-->>App: "He can review 20 papers [E1] ... [E2]"
  App->>G: re-run the check behind E1 and E2
  App-->>Chair: the answer, each citation green when the graph confirms it
```

We tested the alternative: six AI models got the same question and rules with all the data pasted in. The smaller ones were wrong or gave no answer; the best was right after 7 min 40 s and $2.51. Fair Reviewer answered from the graph in 7 to 10 seconds for about $0.0017. Method and every answer: [`docs/ai-test.md`](docs/ai-test.md).

## Setup and run

### 1. Try it in the browser (nothing to install)

Open **https://fair-reviewer.nirvik.workers.dev/app**. The dashboard opens on the Overview, with these steps to try, about two minutes in all:

1. **Ring alert**: four reviewers in a loop, and why every usual check passes them.
2. **Conflicts**: search `Jian Tang` and open paper S-05: a hidden link, with the path and the publications.
3. **Assignment**: expertise matching alone vs. Fair Reviewer's proposal. Click **Approve this assignment**, then **View it**, to see the record in the **Audit log**.
4. **Ask the graph**: click "Which papers can Chuan De Zhou review?". Green citations are facts the app re-checked against the graph.
5. **Cypher console**: `find-every-review-loop` finds the ring without naming anyone. Edit and run any query, as a table or a graph.
6. **Your committee**: click **Try the sample files** to build a real committee's graph from OpenAlex in seconds.

### 2. Run the app on your machine

Prerequisite: [Node.js](https://nodejs.org) 20 or newer.

```bash
git clone https://github.com/nirvikpatel/Fair-Reviewer.git
cd Fair-Reviewer
npm ci
npm run dev
```

Open http://localhost:5173/app. The demo graph loads into Relate in your browser and every check works. The two features that call Workers AI (the hosted "Ask the graph", and expertise matching for a researcher you add live) need the server; for "Ask the graph", add your own AI key as described below.

### 3. Open the stored graph with Python

Prerequisite: Python 3.10 or newer.

```bash
python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install relate-db==1.6.0
python scripts/verify.py
```

`verify.py` opens `data/conference.rl` read-only, runs the app's own queries and checks the results. The end of its output:

```text
co-author conflicts nobody reported: 48
  ring of 4: Rowan Vale -> Imara Castell -> Teodor Lind -> Sana Okoro -> Rowan Vale (papers S-34, S-35, S-36, S-33)
  on their 4 papers: 9.4 from each other vs 4.0 from everyone else
usual assignment (topic matching, skipping reported conflicts): 108 reviewer slots; 27 with a blocking conflict, ...
README numbers: all 6 match this graph

all checks passed
```

Query the file yourself:

```python
import relate

with relate.connect("data/conference.rl", read_only=True) as db:
    rows = db.execute("MATCH p = (a:Reviewer)-[:FAVORED]->{4}(a) RETURN [n IN nodes(p) | n.name] AS ring LIMIT 1").fetchall()
    print(rows[0]["ring"])
```

The same file opens in the [Relate CLI](https://relatedb.ai/docs/get-started/install/), and an MCP host (Claude, Kiro, Cursor) can query it through `relate serve`. These two commands follow the [Relate CLI reference](https://relatedb.ai/docs/reference/cli/); the Python path above is the one we ran against this file.

```bash
relate --database data/conference.rl --read-only --mode table "MATCH (r:Reviewer) RETURN count(r) AS reviewers"
relate serve --database data/conference.rl --mcp stdio --read-only
```

### The AI assistant: provider, model and where to enter a key

- **On the live site** "Ask the graph" uses **Cloudflare Workers AI**, model **`@cf/openai/gpt-oss-120b`** (fallback `@cf/zai-org/glm-4.7-flash`). No key is needed; spending is capped at $5 a day across all visitors.
- **With your own key**, on the live site or with `npm run dev`: open the dashboard, click **Settings** (top right), choose **OpenAI**, **Anthropic**, **Google Gemini** or **OpenRouter**, paste the key, click **Check key** and pick a model that supports tool calls. Your browser calls that provider directly; the key never reaches our server and is kept only in your browser.
- **The full stack locally** (optional, needs a Cloudflare account for Workers AI):

  ```bash
  cp .dev.vars.example .dev.vars     # set AGENT_SECRET to 32 or more random characters
  npm run build
  npx wrangler login
  npx wrangler dev                   # http://localhost:8787
  ```

### Rebuild the dataset (optional)

```bash
pip install -r data/requirements.txt
export CLOUDFLARE_ACCOUNT_ID=... CLOUDFLARE_API_TOKEN=...   # Workers AI, for the expertise vectors
npm run data                                                # build_dataset.py -> make_store.py -> verify.py
```

A rebuild makes about 200 OpenAlex requests (inside the free allowance, no key needed). OpenAlex keeps updating its records, so a fresh rebuild can differ slightly from the committed graph; `verify.py` says which published numbers moved.

## Where the data lives

| What | Where |
|---|---|
| **The persistent Relate store**: the whole demo graph as one file (9 MB) | [`data/conference.rl`](data/conference.rl) |
| The same graph as JSON, which the browser loads into Relate | [`app/public/data/graphlearn-2027.json`](app/public/data/graphlearn-2027.json) |
| Counts and build settings | [`data/manifest.json`](data/manifest.json) |
| The code that builds both | [`data/build_dataset.py`](data/build_dataset.py), [`data/make_store.py`](data/make_store.py) |
| Every Cypher query | [`queries/`](queries/) |
| Your own committee, when you use it | Only in your browser: in memory, plus IndexedDB so it survives a reload. **Remove my data** deletes it. |
| The audit log | In the same graph, plus your browser's local storage |

```mermaid
flowchart LR
  OA[("OpenAlex")] --> B["data/build_dataset.py<br/>real records + simulated conference"]
  B --> J["app/public/data/<br/>graphlearn-2027.json"]
  J --> M["data/make_store.py"] --> F[("data/conference.rl")]
  J --> WEB["Relate in the browser<br/>(in memory)"]
  F --> V["scripts/verify.py<br/>same queries, same numbers"]
```

**What is real and what is simulated.** The researchers, their 4,216 publications (2019–2026), co-authorships and institutions are real public records from OpenAlex (CC0), in the topic "Advanced Graph Neural Networks"; 32 real 2025 papers stand in as submissions. Real conferences never publish bids, review scores or reported conflicts, so those are simulated. The ring is four fictional reviewers with fictional co-authors and institutions, and `verify.py` fails if a real person ever appears in a ring. A conflict of interest is a relationship, not misconduct, and the app says so wherever it shows one.

## Security and privacy

- The graph and every query run in the browser. Uploaded CSV files are read in the browser and never sent anywhere; only ORCID iDs and OpenAlex ids go to OpenAlex.
- The AI gets only the question and the few facts it asks for. The Worker fixes the prompt and tools, signs the model's turns so they can't be forged, and reserves the cost of each call in a Durable Object, so the $5 a day cap holds even under load.
- A strict Content-Security-Policy allows no third-party scripts. Secrets are Worker secrets and are never in this repository.

## Project layout

```text
app/        the web app: React + Vite; Relate runs in app/src/graph/db.worker.ts
worker/     Cloudflare Worker: the AI endpoint, budget guard, OpenAlex proxy
shared/     the AI's system prompt and tool definitions (used by the Worker and the browser)
queries/    every Cypher query
data/       the dataset builder and the Relate store, conference.rl
scripts/    verify.py and build helpers
docs/       ai-test.md: how the AI comparison was run
```

## Built with, and how AI was used

- **Relate by Neo4j**: `@relate/relate-wasm` in the browser, `relate-db` in Python, the single-file store, Cypher patterns, quantified paths, `SHORTEST`, vector and full-text indexes.
- **Front end**: React, TypeScript, Vite, Tailwind CSS, Cytoscape.js, Motion, Lucide, Geist.
- **Hosting**: Cloudflare Workers, Pages, Durable Objects and Workers AI. **Data**: OpenAlex (CC0).
- **AI in the product**: Workers AI `gpt-oss-120b` for Ask the graph and `bge-small-en-v1.5` for expertise vectors, or the judge's own OpenAI, Anthropic, Gemini or OpenRouter key.
- **AI-assisted development**: built with Kiro, an AI coding agent, which wrote much of the code and documentation under the author's direction; the author set the scope, reviewed the changes and tested the app. The demo video's narration is an AI voice (ElevenLabs).

## Limits

- OpenAlex sometimes merges or splits people with the same name, and affiliations can lag a move by a year. Every flag links to its publications so a chair can check.
- A ring alert is a pattern for a human to look at, not proof.
- Your own committee needs ORCID iDs or OpenAlex ids, and up to 400 people without an OpenAlex key (1,500 with one).

## License

Apache-2.0. See [LICENSE](LICENSE).
