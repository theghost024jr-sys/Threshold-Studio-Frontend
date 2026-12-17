ALTER TABLE return_hub_state
ADD COLUMN engine_transition_id TEXT;

ALTER TABLE return_hub_state
ADD COLUMN engine_source_event_ids TEXT NOT NULL DEFAULT '[]';
