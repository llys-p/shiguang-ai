CREATE TABLE ingredient (
    id INT PRIMARY KEY,
    name VARCHAR(40) NOT NULL UNIQUE
);
CREATE TABLE cookware (
    id INT PRIMARY KEY,
    name VARCHAR(40) NOT NULL UNIQUE
);
CREATE TABLE recipe (
    id INT PRIMARY KEY,
    title VARCHAR(80) NOT NULL,
    minutes INT NOT NULL,
    intro VARCHAR(250) NOT NULL
);
CREATE TABLE recipe_tool (
    recipe_id INT NOT NULL,
    tool_id INT NOT NULL,
    PRIMARY KEY (recipe_id, tool_id),
    FOREIGN KEY (recipe_id) REFERENCES recipe(id),
    FOREIGN KEY (tool_id) REFERENCES cookware(id)
);
CREATE TABLE recipe_item (
    recipe_id INT NOT NULL,
    ingredient_id INT NOT NULL,
    grams_per_person INT NOT NULL,
    PRIMARY KEY (recipe_id, ingredient_id),
    FOREIGN KEY (recipe_id) REFERENCES recipe(id),
    FOREIGN KEY (ingredient_id) REFERENCES ingredient(id)
);
CREATE TABLE recipe_step (
    recipe_id INT NOT NULL,
    position_no INT NOT NULL,
    instruction VARCHAR(240) NOT NULL,
    PRIMARY KEY (recipe_id, position_no),
    FOREIGN KEY (recipe_id) REFERENCES recipe(id)
);
CREATE TABLE swap_option (
    recipe_id INT NOT NULL,
    source_id INT NOT NULL,
    target_id INT NOT NULL,
    grams_per_person INT NOT NULL,
    note VARCHAR(200) NOT NULL,
    PRIMARY KEY (recipe_id, source_id, target_id),
    FOREIGN KEY (recipe_id, source_id) REFERENCES recipe_item(recipe_id, ingredient_id),
    FOREIGN KEY (target_id) REFERENCES ingredient(id)
);
