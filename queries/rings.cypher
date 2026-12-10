// name: ring-cycles
// A collusion ring is a cycle of FAVORED edges: each member bid eagerly on the
// next member's paper and scored it 8 or higher. One row per rotation; the app
// keeps one row per member set.
MATCH p = (a:Reviewer)-[:FAVORED]->{2,6}(a)
WITH p, [n IN nodes(p) | n.id][0..-1] AS members
WHERE ALL(i IN range(0, size(members) - 1)
          WHERE NONE(j IN range(i + 1, size(members) - 1) WHERE members[i] = members[j]))
  AND members[0] = reduce(lo = members[0], m IN members | CASE WHEN m < lo THEN m ELSE lo END)
RETURN members,
       [f IN relationships(p) | f.submission] AS papers,
       [f IN relationships(p) | f.score] AS scores;

// name: ring-score-gap
// For each paper written by a ring member: the average score from ring members
// against the average score from everyone else.
UNWIND $members AS mid
MATCH (author:Person {id: mid})-[:SUBMITTED]->(s:Submission)<-[rv:REVIEWED]-(r:Reviewer)
WITH s, rv, r.id IN $members AS fromRing
RETURN s.id AS submission, s.title AS title,
       avg(CASE WHEN fromRing THEN rv.score END) AS ringAvg,
       avg(CASE WHEN NOT fromRing THEN rv.score END) AS othersAvg,
       count(CASE WHEN fromRing THEN 1 END) AS ringReviews,
       count(CASE WHEN NOT fromRing THEN 1 END) AS otherReviews
ORDER BY submission;

// name: ring-bid-focus
// How much of each member's eager bidding went to other members' papers.
UNWIND $members AS mid
MATCH (r:Reviewer {id: mid})-[b:BID]->(s:Submission)
OPTIONAL MATCH (s)<-[:SUBMITTED]-(a:Person) WHERE a.id IN $members AND a.id <> mid
WITH r, b, s, count(a) > 0 AS toRing
RETURN r.id AS member, r.name AS name,
       count(b) AS bids,
       count(CASE WHEN toRing THEN 1 END) AS bidsOnRing,
       count(CASE WHEN b.level = 'eager' AND toRing THEN 1 END) AS eagerOnRing;

// name: ring-hidden-ties
// The people the members share without ever writing together directly.
UNWIND $members AS x
UNWIND $members AS y
WITH x, y WHERE x < y
MATCH (a:Person {id: x})-[:COAUTHOR]-(m:Person)-[:COAUTHOR]-(b:Person {id: y})
RETURN x AS memberA, y AS memberB, collect(DISTINCT m.name) AS sharedCoauthors,
       EXISTS { (a)-[:COAUTHOR]-(b) } AS directCoauthors
