# Demo video script (about 2 minutes)

Record the live site at 1440×900 in a fresh window: https://fair-reviewer.nirvik.workers.dev
Speak slowly; each block is about 15 to 20 seconds.

## 0:00 The problem (Overview, top)

> "Conferences assign thousands of papers to reviewers, and conflict checks mostly trust what reviewers declare. Researchers have documented collusion rings: reviewers who quietly get assigned to each other's papers and score them up. Fair Reviewer finds these with a graph."

Show the hero and the loading line in the sidebar: *Relate · WebAssembly · 7,228 nodes · loaded in under 2 s*.

> "This is Relate, Neo4j's embedded graph database, running inside this browser tab, on real publication records from OpenAlex."

## 0:20 The result (Overview, comparison card)

Scroll to "What changes when the assignment can see the graph".

> "Round one was assigned the usual way: topic matching plus declared conflicts. It put a conflicted reviewer on 27 of 108 slots, and 8 slots went to ring members reviewing each other. With the graph: zero, and the topic match barely moves."

## 0:40 The ring (Ring alert)

Click **See the ring alert**.

> "Four reviewers, four institutions, no shared papers, no declared conflicts: every direct check passes. But each bid eagerly on the next one's paper and scored it 9 or 10, while the independent reviewer gave 4. One Cypher pattern finds the loop: a quantified path that comes back to where it started. And they share two hidden co-authors."

Point at the score gap table, then click **Flag for human review**. (Mention: the ring is fictional people, planted to show the pattern.)

## 1:00 Proof for every flag (Conflicts)

Open **Conflicts**, click **Hidden tie**, open a row.

> "Every flag opens its evidence: plain sentences, the path in the graph, the real publications behind each link, and the exact Cypher that found it. I can change the policy, say co-authors within 3 years, and every rule re-runs in the browser in milliseconds."

Move the "Co-authored within" slider once.

## 1:20 Fair assignment (Fair assignment, S-05)

> "Here, topic matching alone would pick a reviewer with a hidden tie. Fair Reviewer picks the best experts who are clean, and shows the strong matches it kept off, and why."

Optional (10 s): **Add a real researcher**, search a well-known name, Add: their real publications stream in and their conflicts appear.

## 1:35 Ask the graph (Ask)

Click "Why can't Teodor Lind review S-33?".

> "The AI can't guess. It can only walk the graph through tools, and every fact it states carries an evidence id. The app re-runs a Cypher check for each citation: green means the graph confirms it. Each answer, with every tool call and the nodes it touched, is written back into the graph as an audit trail."

## 1:50 Close (Cypher console or README)

> "Everything runs in the browser, the AI has a hard five-dollar daily cap, and the whole graph ships as one Relate file you can query from Python, the CLI, or your own agent over MCP. Fair Reviewer: fair reviews, with proof."
