CREATE TABLE guest_recommendation_preference (
    token_hash CHAR(64) PRIMARY KEY,
    mode_name VARCHAR(24) NOT NULL,
    taste_weight INT NOT NULL,
    nutrition_weight INT NOT NULL,
    pantry_weight INT NOT NULL,
    budget_weight INT NOT NULL,
    convenience_weight INT NOT NULL,
    exploration_weight INT NOT NULL,
    version_no INT NOT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT fk_recommendation_owner FOREIGN KEY (token_hash) REFERENCES plan_guest(token_hash)
);
