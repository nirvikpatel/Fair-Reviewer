# Demo video script (about 2 minutes)

Record the live site at 1440×900 in a fresh window: https://fair-reviewer.nirvik.workers.dev
Speak slowly; each block is about 15 to 20 seconds. The screen names below match the dashboard sidebar.

## 0:00 Who it is for (landing page)

Start on the landing page. Let the hero story play through its five steps (Maya, Sam, "Usual check: OK", Lee and Kim, the flag); the pill reads "For academic peer review".

> "Fair Reviewer is for academic peer review: conference program chairs, journal editors and grant panels. They assign researchers to review research, and conflict checks mostly trust what reviewers declare. Researchers have documented collusion rings: reviewers who quietly get assigned to each other's papers and score them up."

Scroll once to "Why not the usual check, or just ask an AI?" and pause on the table for two seconds. Then click **Explore the demo**. A pop-up explains what is real and what is simulated; hold it for two seconds, then click **Start exploring**.

## 0:20 Ask the graph (the dashboard home)

Point at the two cards on the right: "Why not the usual conflict check?" and "Why not just ask an AI chatbot?".

> "This is Relate, Neo4j's embedded graph database, running in this browser tab on real publication records from OpenAlex. A chatbot has never seen this committee and can't show its work. Here the graph does the checking and the AI only explains."

Click "Is there a collusion ring on the committee? Explain the evidence." While it answers:

> "The AI can only walk the graph through tools. Every fact it states carries an evidence id, and the app re-runs a Cypher check for each one: green means the graph confirms it."

Click one green citation chip.

## 0:45 The ring (Ring alert)

Click **Ring alert** in the sidebar.

> "Four reviewers, four institutions, no shared papers, no declared conflicts: every direct check passes. But each bid eagerly on the next one's paper and scored it 9 or 10, while independent reviewers gave 4. One Cypher pattern finds the loop: a quantified path that comes back to where it started."

Point at the score gap, then click **Flag for human review**. Say that the ring is fictional people, planted to show the pattern.

## 1:05 Proof for every flag (Conflicts)

Open **Conflicts**, click the **Hidden link** tab, open a row.

> "Every flag opens its evidence: plain sentences, the path in the graph, the real publications behind each link, and the exact Cypher that found it. Change the policy, say co-authors within 3 years, and every rule re-runs in the browser."

Close the panel, click **Policy** and move the "Co-authored within" slider once.

## 1:20 Assignment (S-05)

Open **Assignment** and pick S-05.

> "Round one put 27 conflicted reviewers on 108 slots. Fair Reviewer picks the best experts with no conflict, lists the strong matches it kept off and why, and the topic match barely moves."

## 1:35 Your own committee

Click **Your committee** in the switch at the top. In the pop-up, click **Try the sample files**.

> "That was the demo. Here is a real committee: eight real recommender-systems papers and 24 real reviewers, from two CSV files with ORCID iDs. The files never leave the browser; only the ids go to OpenAlex. Seconds later every screen shows this committee: six of its 24 current assignments have a conflict, and Fair Reviewer fixes all of them."

## 1:50 Close (For judges)

Open **For judges** and scroll to the architecture diagram.

> "Everything runs in the browser, the AI has a hard five-dollar daily cap, and the whole graph ships as one Relate file you can query from Python, the CLI, or your own agent over MCP. Fair Reviewer: fair academic peer review, with proof."
