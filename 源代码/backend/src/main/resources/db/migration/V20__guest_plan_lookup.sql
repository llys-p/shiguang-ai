-- Keep each role's paged plan lookup indexed as the history grows.
CREATE INDEX idx_guest_plan_owner_date ON plan_guest_entry (token_hash, planned_date, meal, created_at, id);
