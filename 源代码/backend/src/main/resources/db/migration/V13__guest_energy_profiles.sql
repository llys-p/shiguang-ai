-- Reuses the existing per-role anonymous credential. Raw bearer tokens never enter these tables.
CREATE TABLE guest_energy_profile (
    token_hash CHAR(64) PRIMARY KEY,
    version_no INT NOT NULL,
    profile_json VARCHAR(4000) NOT NULL,
    result_json VARCHAR(4000) NOT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT fk_energy_profile_owner FOREIGN KEY (token_hash) REFERENCES plan_guest(token_hash)
);

CREATE TABLE guest_energy_history (
    id VARCHAR(36) PRIMARY KEY,
    token_hash CHAR(64) NOT NULL,
    version_no INT NOT NULL,
    profile_json VARCHAR(4000) NOT NULL,
    result_json VARCHAR(4000) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT fk_energy_history_owner FOREIGN KEY (token_hash) REFERENCES plan_guest(token_hash),
    CONSTRAINT uq_energy_owner_version UNIQUE (token_hash, version_no)
);
