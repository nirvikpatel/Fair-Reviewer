// Schema: one key per label, plus the search indexes.
// Runs before the data is loaded (browser and data/make_store.py alike).
CREATE CONSTRAINT person_id IF NOT EXISTS FOR (p:Person) REQUIRE p.id IS UNIQUE;
CREATE CONSTRAINT work_id IF NOT EXISTS FOR (w:Work) REQUIRE w.id IS UNIQUE;
CREATE CONSTRAINT submission_id IF NOT EXISTS FOR (s:Submission) REQUIRE s.id IS UNIQUE;
CREATE CONSTRAINT institution_id IF NOT EXISTS FOR (i:Institution) REQUIRE i.id IS UNIQUE;
CREATE CONSTRAINT topic_id IF NOT EXISTS FOR (t:Topic) REQUIRE t.id IS UNIQUE;
CREATE FULLTEXT INDEX person_name IF NOT EXISTS FOR (p:Person) ON EACH [p.name];
CREATE FULLTEXT INDEX submission_text IF NOT EXISTS FOR (s:Submission) ON EACH [s.title, s.abstract]
