# Demo video script (about 2 minutes 15 seconds)

Record the live site at 1440×900 in a fresh window: https://fair-reviewer.nirvik.workers.dev
Speak slowly; each block is about 15 to 20 seconds. The screen names below match the dashboard sidebar.

## 0:00 The problem (landing page)

Start on the landing page. Let the hero graph draw itself.

> "Conferences assign thousands of papers to reviewers, and conflict checks mostly trust what reviewers declare. Researchers have documented collusion rings: reviewers who quietly get assigned to each other's papers and score them up. Fair Reviewer finds these with a graph."

Scroll once to "The pattern only a graph sees" so the ring loop animates, then click **Explore the demo**. A pop-up explains what is real and what is simulated; hold it for two seconds, then click **Start exploring**.

## 0:20 The result (Overview)

Point at the sidebar footer: *Graph loaded in this tab · 7,174 nodes · 23,097 relationships*.

> "This is Relate, Neo4j's embedded graph database, running inside this browser tab, on real publication records from OpenAlex. Round one was assigned the usual way: topic matching plus declared conflicts. It put a conflicted reviewer on 27 of 108 slots, and 8 slots went to ring members reviewing each other. With the graph: zero, and the topic match barely moves."

Show "Needs your attention" and the "Round one vs. Fair Reviewer" table.

## 0:40 The ring (Ring alert)

Click the first item, **A suspected collusion ring of 4 reviewers**.

> "Four reviewers, four institutions, no shared papers, no declared conflicts: every direct check passes. But each bid eagerly on the next one's paper and scored it 9 or 10, while independent reviewers gave 4. One Cypher pattern finds the loop: a quantified path that comes back to where it started. And they share two hidden co-authors."

Point at the score gap, then click **Flag for human review**. Say that the ring is fictional people, planted to show the pattern.

## 1:00 Proof for every flag (Conflicts)

Open **Conflicts**, click the **Hidden tie** tab, open a row.

> "Every flag opens its evidence: plain sentences, the path in the graph, the real publications behind each link, and the exact Cypher that found it. I can change the policy, say co-authors within 3 years, and every rule re-runs in the browser in milliseconds."

Close the panel, click **Policy** and move the "Co-authored within" slider once.

## 1:20 Assignment (S-05)

Open **Assignment** and pick S-05.

> "Topic matching alone would put a reviewer from an author's own institution on this paper. Fair Reviewer picks the best experts with no conflict, and lists the strong matches it kept off, and why."

Optional (10 s): **Add a researcher**, search a well-known name, click Add: their real publications stream in and their conflicts appear.

## 1:30 Ask the graph

Open **Ask the graph** and click "Why can't Teodor Lind review S-33?".

> "The AI can't guess. It can only walk the graph through tools, and every fact it states carries an evidence id. The app re-runs a Cypher check for each citation: green means the graph confirms it. Each answer, with every tool call and the nodes it touched, is written back into the graph as an audit trail."

Click a green citation chip.

## 1:45 Your own committee (Your data)

Click **Your data** in the switch at the top. Close the pop-up with **Try the sample files** (or click that button on the page).

> "That was the demo. Here is the same thing on a real committee: eight real recommender-systems papers and 24 real reviewers, from two CSV files with ORCID iDs. The files never leave the browser; only the ids go to OpenAlex. Seconds later, every screen shows this committee: six of its 24 current assignments have a conflict, and Fair Reviewer fixes all of them."

## 2:00 Close (For judges)

Open **For judges** and scroll to the architecture diagram.

> "Everything runs in the browser, the AI has a hard five-dollar daily cap, and the whole graph ships as one Relate file you can query from Python, the CLI, or your own agent over MCP. Fair Reviewer: fair reviews, with proof."
