/**
 * Builds app/public/samples/committee.json: the "Your data" sample committee,
 * made by the same browser code (app/src/own) from app/public/samples/*.csv.
 * The app loads it only when a visitor's live OpenAlex lookups cannot run
 * (their network's free allowance is spent, or OpenAlex is unreachable).
 *
 *   npm run sample-snapshot      (about 60 OpenAlex requests)
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parsePairs, parsePapers, parseReviewers, refKey } from "../app/src/own/files";
import { buildCommittee } from "../app/src/own/build";

// OpenAlex shares one keyless budget per client; identify this script as its own client.
const realFetch = globalThis.fetch;
globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) =>
  realFetch(input, { ...init, headers: { ...(init?.headers as Record<string, string>), "User-Agent": "FairReviewer-sample/1.0 (+https://github.com/nirvikpatel/Fair-Reviewer)" } })) as typeof fetch;

// Run from the repository root (npm run sets the working directory there).
const dir = join(process.cwd(), "app", "public", "samples");
const read = (name: string) => readFileSync(join(dir, name), "utf8");
const papers = parsePapers(read("papers.csv"));
const reviewers = parseReviewers(read("reviewers.csv"));
const pairs = parsePairs(read("pairs.csv"), new Set(papers.rows.map((p) => p.ref)), new Set(reviewers.rows.map((r) => refKey(r.id))));
for (const p of [papers, reviewers, pairs]) if (p.errors.length) throw new Error(p.errors.join("; "));

const graph = await buildCommittee(
  {
    papers: papers.rows,
    reviewers: reviewers.rows,
    pairs: pairs.rows,
    settings: { name: "Sample: recommender-systems committee", year: 2026, perPaper: 3, load: 4, scoreMax: 10, apiKey: process.env.OPENALEX_API_KEY || "" },
  },
  () => undefined,
);
writeFileSync(join(dir, "committee.json"), JSON.stringify(graph));
console.log(`wrote committee.json: ${graph.meta.own?.papers} papers, ${graph.meta.own?.reviewers} reviewers, ${graph.meta.own?.people} people, ${graph.meta.own?.openalexCalls} OpenAlex calls`);
