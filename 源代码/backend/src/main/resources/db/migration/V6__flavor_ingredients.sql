-- 可选调味食材。基础菜谱不强制使用，只有用户要求酸/辣时才提示。
INSERT INTO ingredient (id, name) VALUES (41, '小米椒'), (42, '米醋');

CREATE TABLE recipe_flavor_option (
    recipe_id INT NOT NULL,
    flavor VARCHAR(10) NOT NULL,
    ingredient_id INT NOT NULL,
    grams_per_person INT NOT NULL,
    instruction VARCHAR(200) NOT NULL,
    PRIMARY KEY (recipe_id, flavor),
    FOREIGN KEY (recipe_id) REFERENCES recipe(id),
    FOREIGN KEY (ingredient_id) REFERENCES ingredient(id)
);

-- 只给适合调整口味的咸味菜登记变体；原菜谱仍可按原做法烹饪。
INSERT INTO recipe_flavor_option (recipe_id, flavor, ingredient_id, grams_per_person, instruction) VALUES
 (1,'SPICY',41,3,'炒番茄时加入切碎的小米椒，炒熟后再与鸡蛋拌匀。'),
 (2,'SPICY',41,3,'香菇煮透后加入少量切碎的小米椒，与豆腐一起煮熟。'),
 (4,'SPICY',41,3,'炒西葫芦时加入切碎的小米椒，炒熟后再倒回鸡蛋。'),
 (5,'SPICY',41,3,'豆腐煮好后加入少量切碎的小米椒，再下青菜煮熟。'),
 (6,'SPICY',41,3,'土豆片焖熟后加入切碎的小米椒，翻炒均匀。'),
 (7,'SPICY',41,3,'豆芽炒熟后加入少量切碎的小米椒，再放韭菜炒软。'),
 (8,'SPICY',41,3,'西兰花焖熟后加入切碎的小米椒，与熟虾仁翻匀。'),
 (10,'SPICY',41,3,'拌面时加入少量切碎的小米椒，拌匀后尝味。'),
 (13,'SPICY',41,3,'四季豆彻底焖熟后加入切碎的小米椒，与蘑菇收汁。'),
 (14,'SPICY',41,3,'白菜与粉丝煮熟后加入少量切碎的小米椒。'),
 (15,'SPICY',41,3,'茄子焖软后加入切碎的小米椒，与青椒一起炒熟。'),
 (18,'SPICY',41,3,'五花肉和菜花炒熟后加入切碎的小米椒，翻匀。'),
 (20,'SPICY',41,3,'卷心菜炒熟前加入少量切碎的小米椒，翻匀。'),
 (21,'SPICY',41,3,'香菇与豆腐煮透后加入少量切碎的小米椒，再下菠菜煮熟。'),
 (1,'SOUR',42,5,'番茄炒出汁后少量加入米醋，尝味后再拌入熟鸡蛋。'),
 (2,'SOUR',42,5,'香菇豆腐汤煮好后少量加入米醋，先尝味再添。'),
 (4,'SOUR',42,5,'西葫芦与鸡蛋炒熟后少量加入米醋，翻匀即出锅。'),
 (5,'SOUR',42,5,'青菜豆腐汤煮好后少量加入米醋，先尝味再添。'),
 (6,'SOUR',42,5,'土豆片炒熟后少量加入米醋，翻匀即出锅。'),
 (7,'SOUR',42,5,'豆芽与韭菜炒熟后少量加入米醋，翻匀即出锅。'),
 (8,'SOUR',42,5,'西兰花与虾仁炒熟后少量加入米醋，翻匀即出锅。'),
 (10,'SOUR',42,5,'拌面时少量加入米醋，拌匀后尝味。'),
 (14,'SOUR',42,5,'白菜粉丝煮好后少量加入米醋，先尝味再添。'),
 (15,'SOUR',42,5,'茄子和青椒炒熟后少量加入米醋，翻匀即出锅。'),
 (20,'SOUR',42,5,'卷心菜炒熟后少量加入米醋，翻匀即出锅。'),
 (21,'SOUR',42,5,'香菇菠菜豆腐汤煮好后少量加入米醋，先尝味再添。');
