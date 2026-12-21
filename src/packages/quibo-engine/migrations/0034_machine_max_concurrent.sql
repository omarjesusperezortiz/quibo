-- The dispatcher's run cap, reported in its heartbeat; null until an engine that knows it reports.
ALTER TABLE machines ADD COLUMN max_concurrent integer CHECK (max_concurrent > 0);
