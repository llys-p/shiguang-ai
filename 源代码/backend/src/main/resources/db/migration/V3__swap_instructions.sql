CREATE TABLE swap_step (
    recipe_id INT NOT NULL,
    source_id INT NOT NULL,
    target_id INT NOT NULL,
    position_no INT NOT NULL,
    instruction VARCHAR(240) NOT NULL,
    PRIMARY KEY (recipe_id, source_id, target_id, position_no),
    FOREIGN KEY (recipe_id, source_id, target_id) REFERENCES swap_option(recipe_id, source_id, target_id),
    FOREIGN KEY (recipe_id, position_no) REFERENCES recipe_step(recipe_id, position_no)
);
INSERT INTO swap_step VALUES
 (1,1,3,1,'西葫芦切薄片，鸡蛋去壳打散。'),
 (1,1,3,3,'加少量水将西葫芦炒软，再拌入熟蛋，按口味加盐。');
