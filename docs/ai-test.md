# How we tested "just paste the data into an AI"

The landing page, the judges' brief and the demo video compare Fair Reviewer with an AI model that is given the
committee's data directly. This is how that comparison was made, on 10 December 2026, and what each model answered.

## The question and the rules

- **Question:** which of the 36 papers can Chuan De Zhou (a reviewer in the demo conference) review?
- **Rules in the prompt:** the five conflict rules and policy windows the app uses: author; co-author since 2022;
  same institution since 2024; a hidden link (2 or more shared co-authors since 2022); a reported conflict.
- **Right answer:** 20 of 36, with 16 papers blocked. It comes from the app's own Cypher rules run on
  [`data/conference.rl`](../data/conference.rl), the same queries as [`scripts/verify.py`](../scripts/verify.py).
- **Scoring:** each answer was compared paper by paper with the right answer.

## The data each model got

All the records the rules need (people, reviewers, submissions and authors, institutions, all 5,811 co-authorships
with years, 1,452 affiliations, 64 reported conflicts) come to 409,199 characters, or 194,972 tokens for the
gpt-oss tokenizer.

- That is over the 131,072-token limit of the Workers AI models, which refused it. So they got only the rows for
  this one reviewer: 78,129 tokens. We did the retrieval for them.
- The Gemini models have a 1,048,576-token window, so they got everything (328,528 tokens with their tokenizer).

## Results

| Model | Data given | Answer | Verdict | Time, cost |
|---|---|---|---|---|
| gpt-oss-120b (Workers AI, low effort) | one reviewer's rows | 31 of 36, in two runs | wrong: missed 11 and 12 conflicts | about 90–160 s |
| Llama 4 Scout (Workers AI) | one reviewer's rows | 26 of 36 | wrong: missed 9, blocked 3 fine papers, said he wrote S-31 | 74 s |
| gpt-oss-20b (Workers AI, medium effort) | one reviewer's rows | none | used all 60,000 output tokens thinking | 166 s |
| GLM 4.7 Flash (Workers AI) | one reviewer's rows | none | no answer within 5 minutes | 300 s |
| Gemini 4 Hydrogen (medium thinking) | all the data | 20 of 36 | right list; 2 of 16 reasons incomplete | 1 min 55 s, about $0.31 (with a cache discount) |
| Gemini 4 Carbon (medium thinking) | all the data | 20 of 36 | exactly right, reasons too | 7 min 40 s, about $2.51 |
| Fair Reviewer (gpt-oss-120b with graph tools) | the graph | 20 of 36, 2 of 2 citations confirmed | right | 6.6 to 10.2 s and about $0.0017 a run (seven runs on 11 Dec 2026, median 8.2 s; the demo video shows a 7.1 s run) |

Costs come from the token counts each API reported, at list prices. Gemini 4 Carbon needed two calls: the first
spent its 32,768-token output limit on thinking and returned no text, and resuming the same interaction finished it.

## Two more questions (gpt-oss-120b, low effort, the rows for each question)

| Question | Data given | AI alone | The graph |
|---|---|---|---|
| Who has a hidden link to an author of S-05? | about 63,000 tokens | "no reviewers"; it claimed author Yao Ge has no co-authors, though the data listed 9 co-authorships for Yao Ge | Jian Tang and Jiawei Han, each through 2 or more shared co-authors |
| How many co-author conflicts were not reported? | 12,165 characters | 7 | 48 |

At medium and high reasoning effort, the model worked through rows by hand and gave no answer within the
5-minute limit (the last question twice, the first once).

## What this does and does not show

- It compares Fair Reviewer with these specific models, given the data as text, on these questions. It does not show
  that no AI system could do better, for example one given its own graph tools.
- In Fair Reviewer the graph decides and the AI only explains: the model can call eight graph tools and nothing
  else, and every fact it cites is re-checked with Cypher before it is shown.
- A conflict of interest is a relationship, not misconduct. The reported conflicts in the demo are simulated.
