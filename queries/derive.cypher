// Derived structure, computed by Cypher right after loading.
// 1. Role labels, so queries can say (:Reviewer) and (:Author).
MATCH (p:Person) WHERE p.reviewer SET p:Reviewer;
MATCH (p:Person) WHERE p.author SET p:Author;
// 2. FAVORED: reviewer r bid eagerly on a paper written by person a and then
//    scored it 8 or higher. A collusion ring is a cycle of FAVORED edges.
MATCH (r:Reviewer)-[b:BID]->(s:Submission)<-[:SUBMITTED]-(a:Person)
WHERE b.level = 'eager' AND r <> a
MATCH (r)-[rv:REVIEWED]->(s)
WHERE rv.score >= 8
MERGE (r)-[f:FAVORED {submission: s.id}]->(a)
SET f.score = rv.score
