-- Role-scoped, server-recomputed calibration reviews. Raw guest tokens are never stored.
CREATE TABLE guest_energy_calibration_review (
    id VARCHAR(36) PRIMARY KEY,
    token_hash CHAR(64) NOT NULL,
    request_hash CHAR(64) NOT NULL,
    profile_version INT NOT NULL,
    status VARCHAR(24) NOT NULL,
    review_json TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT fk_calibration_owner FOREIGN KEY (token_hash) REFERENCES plan_guest(token_hash),
    CONSTRAINT uq_calibration_input UNIQUE (token_hash, request_hash)
);

CREATE TABLE guest_energy_target_event (
    id VARCHAR(36) PRIMARY KEY,
    token_hash CHAR(64) NOT NULL,
    review_id VARCHAR(36),
    action VARCHAR(24) NOT NULL,
    previous_target INT,
    proposed_target INT,
    confirmed_target INT,
    reason VARCHAR(800) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT fk_target_event_owner FOREIGN KEY (token_hash) REFERENCES plan_guest(token_hash),
    CONSTRAINT fk_target_event_review FOREIGN KEY (review_id) REFERENCES guest_energy_calibration_review(id)
);

CREATE TABLE guest_energy_target_current (
    token_hash CHAR(64) PRIMARY KEY,
    review_id VARCHAR(36) NOT NULL,
    profile_version INT NOT NULL,
    goal VARCHAR(16) NOT NULL,
    baseline_target INT NOT NULL,
    confirmed_target INT NOT NULL,
    effective_date DATE NOT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT fk_target_current_owner FOREIGN KEY (token_hash) REFERENCES plan_guest(token_hash),
    CONSTRAINT fk_target_current_review FOREIGN KEY (review_id) REFERENCES guest_energy_calibration_review(id)
);
