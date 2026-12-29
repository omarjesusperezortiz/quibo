ALTER TABLE workflows
  -- Null follows the organisation's Auto-start.
  ADD COLUMN auto_start boolean,
  -- Its steps were changed in Quibo, so the workflow files leave it alone.
  ADD COLUMN edited_here boolean NOT NULL DEFAULT false;
