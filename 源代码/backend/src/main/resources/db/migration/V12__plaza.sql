-- 美食广场：收藏与专题。菜谱主体仍沿用 recipe / recipe_step / recipe_knowledge，不复制既有数据。
CREATE TABLE plaza_favorite (
    owner_hash CHAR(64) NOT NULL,
    recipe_id INT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (owner_hash, recipe_id),
    FOREIGN KEY (recipe_id) REFERENCES recipe(id)
);
CREATE INDEX idx_plaza_favorite_recipe ON plaza_favorite (recipe_id);

CREATE TABLE plaza_topic (
    id INT PRIMARY KEY,
    slug VARCHAR(40) NOT NULL UNIQUE,
    title VARCHAR(40) NOT NULL,
    intro VARCHAR(160) NOT NULL,
    position_no INT NOT NULL
);

INSERT INTO plaza_topic VALUES
 (1,'quick-10','十分钟快手菜','主厨时间控制在十五分钟以内，工作日也能按时开饭。',1),
 (2,'beginner','适合新手的菜谱','步骤少、判断标准明确，第一次下厨也不容易失手。',2),
 (3,'soup-season','一碗热汤','先煮出汤底再下配料，晚饭配一小碗刚刚好。',3),
 (4,'one-pot','一锅到底','只用一件厨具完成主食和配菜，洗碗更省事。',4),
 (5,'high-protein','高蛋白家常菜','以鸡蛋、豆腐、肉类为主料，适合训练日补充蛋白质。',5);
