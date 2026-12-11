// name: expertise-match
// Reviewers whose publication profile is closest in meaning to the submission:
// a vector search over reviewer expertise embeddings.
MATCH (s:Submission {id: $submission})
MATCH (r:Reviewer)
SEARCH r IN (VECTOR INDEX reviewer_expertise FOR s.embedding LIMIT $k) SCORE AS score
RETURN r.id AS reviewer, r.name AS name, score
ORDER BY score DESC;

// name: topic-overlap
// The OpenAlex topics a reviewer has published in that the submission is about.
MATCH (s:Submission {id: $submission})-[:ABOUT]->(t:Topic)<-[e:EXPERT_IN]-(r:Reviewer)
RETURN r.id AS reviewer, collect(t.name) AS topics, sum(e.works) AS papers
ORDER BY papers DESC;

// name: all-affinities
// Cosine similarity of every reviewer to every submission, for the assignment step.
MATCH (r:Reviewer), (s:Submission)
RETURN r.id AS reviewer, s.id AS submission,
       vector.similarity.cosine(r.expertise, s.embedding) AS affinity;

// name: connection-path
// The shortest chain of co-authorship or shared institution between two people.
MATCH (a:Person {id: $from}), (b:Person {id: $to})
MATCH p = SHORTEST 1 (a)-[:COAUTHOR|AFFILIATED]-{1,4}(b)
RETURN p
