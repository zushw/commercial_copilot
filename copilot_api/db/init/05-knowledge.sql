-- Passages of the documents, searchable by meaning (embedding) and by words (tsv).
CREATE EXTENSION vector;

CREATE TABLE chunks (
    id           integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    strategy     text NOT NULL,      -- how the documents were cut: 'section' or 'fixed'
    title        text NOT NULL,
    customer_id  integer REFERENCES customers (id),  -- set on visit notes
    refs         text[] NOT NULL,    -- document sections contained in the passage
    content      text NOT NULL,
    embedding    vector(384) NOT NULL,
    tsv          tsvector GENERATED ALWAYS AS (to_tsvector('portuguese', content)) STORED
);

-- A visit note follows its customer: only who sees the customer sees the note.
ALTER TABLE chunks ENABLE ROW LEVEL SECURITY;
CREATE POLICY visible_chunks ON chunks FOR SELECT TO copilot_reader USING (
    customer_id IS NULL
    OR EXISTS (SELECT 1 FROM customers c WHERE c.id = chunks.customer_id)
);
GRANT SELECT ON chunks TO copilot_reader;

-- Only the indexing command writes. Local password.
CREATE ROLE copilot_indexer LOGIN PASSWORD 'copilot_indexer';
GRANT SELECT, INSERT, DELETE ON chunks TO copilot_indexer;
CREATE POLICY indexer_all ON chunks TO copilot_indexer USING (true) WITH CHECK (true);
