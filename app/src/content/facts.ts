/**
 * Headline numbers for the landing page and the judge's brief, which render
 * before the graph loads. They are the output of `python scripts/verify.py`
 * and of the dashboard's Overview on the committed graph (default policy).
 */
export const FACTS = {
  nodes: 7174,
  relationships: 23097,
  publications: 4216,
  researchers: 1963,
  reviewers: 76,
  submissions: 36,
  pairs: 2736,
  conflicts: 500,
  hiddenTies: 209,
  undeclaredCoauthor: 48,
  roundOneSlots: 108,
  roundOneConflicted: 27,
  roundOneRing: 8,
  roundOneHidden: 6,
  roundOneAffinity: 0.88,
  fairAffinity: 0.876,
  ringMembers: 4,
  ringAvg: 9.4,
  othersAvg: 4.0,
  ringCycles: 7,
  aiCostPerQuestion: "about $0.001",
};

export const LINKS = {
  repo: "https://github.com/nirvikpatel/Fair-Reviewer",
  readme: "https://github.com/nirvikpatel/Fair-Reviewer#readme",
  aiTest: "https://github.com/nirvikpatel/Fair-Reviewer/blob/main/docs/ai-test.md",
  relate: "https://relatedb.ai",
  openalex: "https://openalex.org",
  hackathon: "https://relate.devpost.com/",
  littman: "https://cacm.acm.org/opinion/collusion-rings-threaten-the-integrity-of-computer-science-research/",
  jecmen: "http://reports-archive.adm.cs.cmu.edu/anon/anon/2024/CMU-CS-24-112.pdf",
  bidding: "https://arxiv.org/html/2402.07860v2",
  openreview: "https://openreview.net/about",
};
