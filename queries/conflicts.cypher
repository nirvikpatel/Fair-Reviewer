// name: conflict-author
// Rule A: the reviewer is an author of the submission.
MATCH (r:Reviewer)-[:SUBMITTED]->(s:Submission)
RETURN r.id AS reviewer, s.id AS submission, 'AUTHOR' AS rule, r.id AS author,
       [] AS via, [] AS works, null AS institution, null AS lastYear;

// name: conflict-coauthor
// Rule B: the reviewer co-wrote a paper with a submission author since $coauthorSince.
MATCH (r:Reviewer)-[c:COAUTHOR]-(a:Person)-[:SUBMITTED]->(s:Submission)
WHERE r <> a AND c.lastYear >= $coauthorSince AND NOT (r)-[:SUBMITTED]->(s)
RETURN r.id AS reviewer, s.id AS submission, 'COAUTHOR' AS rule, a.id AS author,
       [] AS via, c.works AS works, null AS institution, c.lastYear AS lastYear;

// name: conflict-institution
// Rule C: the reviewer and a submission author were at the same institution since $institutionSince.
MATCH (r:Reviewer)-[ra:AFFILIATED]->(i:Institution)<-[aa:AFFILIATED]-(a:Person)-[:SUBMITTED]->(s:Submission)
WHERE r <> a AND ra.lastYear >= $institutionSince AND aa.lastYear >= $institutionSince
  AND NOT (r)-[:SUBMITTED]->(s)
RETURN r.id AS reviewer, s.id AS submission, 'INSTITUTION' AS rule, a.id AS author,
       [] AS via, [] AS works, i.id AS institution, CASE WHEN ra.lastYear < aa.lastYear THEN ra.lastYear ELSE aa.lastYear END AS lastYear;

// name: conflict-shared-coauthors
// Rule D (hidden tie): the reviewer never wrote with the author, but both wrote with
// at least $minShared of the same people since $sharedSince. Direct-link checks miss this.
// The per-pair checks run after grouping, once per reviewer-author pair instead of
// once per shared co-author: same rows, about three times faster.
MATCH (r:Reviewer)-[c1:COAUTHOR]-(m:Person)-[c2:COAUTHOR]-(a:Person)-[:SUBMITTED]->(s:Submission)
WHERE r <> a AND m <> r AND m <> a
  AND c1.lastYear >= $sharedSince AND c2.lastYear >= $sharedSince
WITH r, s, a, collect(DISTINCT m.id) AS via
WHERE size(via) >= $minShared
  AND NOT (r)-[:SUBMITTED]->(s)
  AND NOT EXISTS { MATCH (r)-[c:COAUTHOR]-(a) WHERE c.lastYear >= $coauthorSince }
RETURN r.id AS reviewer, s.id AS submission, 'SHARED_COAUTHORS' AS rule, a.id AS author,
       via, [] AS works, null AS institution, null AS lastYear;

// name: conflict-declared
// Rule E: the reviewer listed a submission author in their declared conflicts.
MATCH (r:Reviewer)-[:DECLARED_CONFLICT]-(a:Person)-[:SUBMITTED]->(s:Submission)
RETURN r.id AS reviewer, s.id AS submission, 'DECLARED' AS rule, a.id AS author,
       [] AS via, [] AS works, null AS institution, null AS lastYear
