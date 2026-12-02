-- Opaque per-role guest credential owns only plans explicitly saved through the API.
-- Existing device-local plans are preserved and may be mirrored by the client.
CREATE TABLE plan_guest (
    token_hash CHAR(64) PRIMARY KEY,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE TABLE plan_guest_entry (
    id VARCHAR(36) PRIMARY KEY,
    token_hash CHAR(64) NOT NULL,
    recipe_id INT NOT NULL,
    planned_date DATE NOT NULL,
    meal VARCHAR(12) NOT NULL,
    servings INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT fk_guest_plan_owner FOREIGN KEY (token_hash) REFERENCES plan_guest(token_hash),
    CONSTRAINT fk_guest_plan_recipe FOREIGN KEY (recipe_id) REFERENCES recipe(id),
    CONSTRAINT uq_guest_plan_dish UNIQUE (token_hash, planned_date, meal, recipe_id)
);
