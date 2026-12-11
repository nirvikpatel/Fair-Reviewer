<!-- The narration of the submitted demo video (v5, 1:58), with the sources of every number shown on screen. -->
# Fair Reviewer demo video v5: narration

Voice: ElevenLabs **Mark - Natural Conversations** (`UgBBYS2sOqTuMpoF3BR0`), model `eleven_v4`. Times are where each line starts in `fair-reviewer-demo.mp4` (1:58.1). The official rules allow a video of up to 2 minutes.

v5 keeps v4's story and voice, re-recorded on the revised landing page and dashboard (Overview as the home, the simulated-data notice, the new Conflicts, Assignment, Ring alert and Ask screens). One line changed: "with every fact checked" became "with every cited fact re-checked", which is what the app does.

- **0:00.1 hook**: Imagine your paper is rejected by a reviewer with a hidden conflict of interest... Would anyone notice?
- **0:06.9 scale**: At NeurIPS twenty twenty-five, twenty-one thousand papers met twenty-two thousand reviewers... and the usual check mostly trusts what reviewers report themselves.
- **0:17.2 title**: Fair Reviewer makes those hidden links visible, for anyone who runs peer review.
- **0:22.5 conflict**: This is the demo dashboard: real OpenAlex records, running on Relate in your browser. This reviewer never wrote with the author of S zero five, so the usual check passes him. But they share two co-authors. Here's the path, and the papers.
- **0:39.1 ring**: Some conflicts hide in loops. We planted four fictional reviewers who never wrote together... yet they score each other's papers nine point four. Everyone else? Four. Relate finds the loop with one Cypher query, and flags it for human review.
- **0:55.2 assign**: Finding conflicts is half the job. Fair Reviewer also fixes the assignment: conflicted slots go from twenty-seven to zero, and expertise barely moves.
- **1:05.6 whyai**: So why not just paste the data into an AI? We tested six models. The small ones got it wrong. The best Gemini got it right... in seven minutes forty, for two dollars fifty-one.
- **1:18.2 graph**: Fair Reviewer asks the graph: the same answer in under eight seconds, for a fraction of a cent, with every cited fact re-checked.
- **1:28.2 own**: Got your own committee? Upload two CSV files, and Fair Reviewer builds the graph from OpenAlex in seconds. Your files never leave the browser.
- **1:37.5 arch**: Why Relate? It runs inside the browser, so the committee's graph never leaves your machine, and one path query finds hidden links and loops. Relate finds the facts; the AI only explains them.
- **1:50.9 end**: Research should be judged on its merit... not on who knows whom. Fair Reviewer.

Numbers on screen and where they come from:

- NeurIPS 2025: 21,575 main-track submissions (NeurIPS blog, 30 Sep 2025) and 21,921 technical reviewers (NeurIPS 2025 fact sheet); 21,575 × 21,921 ≈ 473 million possible reviewer–paper pairs.
- Hidden link: Jian Tang and S-05 (author Yao Ge), via shared co-authors Zhiyong Lu and Qiao Jin, real OpenAlex records.
- Ring: four fictional reviewers planted in the demo; 9.4 average from each other vs 4.0 from everyone else.
- Assignment: 27 → 0 conflicted slots; average expertise match 0.880 → 0.876, 99.5% retained.
- Six-model test (10 Dec 2026): Gemini 4 Carbon right in 7 min 40 s for $2.51; four smaller models wrong or no answer; Gemini 4 Hydrogen right list in 1 min 55 s for $0.31 with 2 of 16 reasons incomplete.
- Fair Reviewer on the same question (recorded 11 Dec 2026): 20 of 36, 2 of 2 citations confirmed, 7.1 s, $0.0017 of Workers AI (about 64× faster and 1,500× cheaper than Gemini 4 Carbon on this question). Six runs that morning took 6.6 to 10.2 s; the video shows the sixth.
- The Ask answer and the sample-committee build are shown at 3× speed, labelled on screen; the clock shows real seconds.
