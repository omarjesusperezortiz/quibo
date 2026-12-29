-- The names of the steps a decision took the ticket past, for as long as they stay behind it.
ALTER TABLE ticket_positions ADD COLUMN jumped jsonb NOT NULL DEFAULT '[]';
