-- 补充 AI 菜谱常用调料的营养成分参考值（每 100 克可食部）。
-- 仅收录有公开参考值的常见调料；未收录食材仍按“未知”处理，不按 0 计入。
INSERT INTO ingredient (id, name) VALUES (101, '食用油');
INSERT INTO ingredient (id, name) VALUES (102, '食盐');
INSERT INTO ingredient (id, name) VALUES (103, '酱油');
INSERT INTO ingredient (id, name) VALUES (104, '蚝油');
INSERT INTO ingredient (id, name) VALUES (105, '生姜');
INSERT INTO ingredient (id, name) VALUES (106, '淀粉');
INSERT INTO ingredient (id, name) VALUES (107, '清水');
INSERT INTO ingredient (id, name) VALUES (108, '白砂糖');

INSERT INTO ingredient_nutrition (ingredient_id, kcal, protein_g, fat_g, carbs_g, reference) VALUES
 (101, 899, 0, 99.9, 0, '中国食物成分表参考值（植物油）'),
 (102, 0, 0, 0, 0, '中国食物成分表参考值（食盐）'),
 (103, 63, 5.6, 0.1, 10.1, '中国食物成分表参考值（酱油）'),
 (104, 114, 1.8, 0.1, 26.0, '中国食物成分表参考值（蚝油）'),
 (105, 41, 1.3, 0.6, 7.9, '中国食物成分表参考值（姜）'),
 (106, 346, 1.2, 0.1, 85.0, '中国食物成分表参考值（玉米淀粉）'),
 (107, 0, 0, 0, 0, '中国食物成分表参考值（水）'),
 (108, 400, 0, 0, 99.9, '中国食物成分表参考值（白砂糖）');