-- 开放式菜谱库：在既有 recipe 体系上做最小扩展，不复制第二套菜谱表。
-- 所有来源（系统 / AI 共创 / 用户原创 / 外部导入）共用 recipe、recipe_item、recipe_tool、recipe_step。
ALTER TABLE recipe ADD COLUMN source VARCHAR(20) NOT NULL DEFAULT 'SYSTEM';
ALTER TABLE recipe ADD COLUMN owner_hash CHAR(64);
ALTER TABLE recipe ADD COLUMN status VARCHAR(12) NOT NULL DEFAULT 'PUBLISHED';
ALTER TABLE recipe ADD COLUMN current_version INT NOT NULL DEFAULT 1;
ALTER TABLE recipe ADD COLUMN content_hash CHAR(64);
ALTER TABLE recipe ADD COLUMN source_url VARCHAR(500);
ALTER TABLE recipe ADD COLUMN source_credit VARCHAR(200);
ALTER TABLE recipe ADD COLUMN shared_at TIMESTAMP;
ALTER TABLE recipe ADD COLUMN deleted_at TIMESTAMP;
ALTER TABLE recipe ADD COLUMN created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE recipe ADD COLUMN updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;

-- 历史计划记录当时的菜谱版本；老数据为 NULL 时按当前版本读取。
ALTER TABLE plan_guest_entry ADD COLUMN recipe_version INT;

-- 每次保存/修改都追加一个不可变版本快照，历史计划与饮食记录不受后续修改影响。
CREATE TABLE recipe_version (
    recipe_id INT NOT NULL,
    version_no INT NOT NULL,
    source VARCHAR(20) NOT NULL,
    title VARCHAR(80) NOT NULL,
    snapshot TEXT NOT NULL,
    nutrition TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (recipe_id, version_no),
    FOREIGN KEY (recipe_id) REFERENCES recipe(id)
);

-- 食材营养参考值（每 100 克可食部）。未收录或新增食材没有记录时按“未知”处理，绝不当成 0。
CREATE TABLE ingredient_nutrition (
    ingredient_id INT PRIMARY KEY,
    kcal DECIMAL(8,2) NOT NULL,
    protein_g DECIMAL(8,2) NOT NULL,
    fat_g DECIMAL(8,2) NOT NULL,
    carbs_g DECIMAL(8,2) NOT NULL,
    reference VARCHAR(120) NOT NULL,
    FOREIGN KEY (ingredient_id) REFERENCES ingredient(id)
);

INSERT INTO ingredient_nutrition (ingredient_id, kcal, protein_g, fat_g, carbs_g, reference) VALUES
 (1,18,0.9,0.2,3.9,'中国食物成分表参考值（番茄）'),
 (2,144,13.3,8.8,2.8,'中国食物成分表参考值（鸡蛋）'),
 (3,19,0.8,0.2,3.8,'中国食物成分表参考值（西葫芦）'),
 (4,84,8.1,3.7,3.8,'中国食物成分表参考值（北豆腐）'),
 (5,26,2.2,0.3,5.2,'中国食物成分表参考值（鲜香菇）'),
 (6,346,7.4,0.8,77.9,'中国食物成分表参考值（稻米）'),
 (7,23,0.7,0.1,5.3,'中国食物成分表参考值（南瓜）'),
 (8,39,1.0,0.2,8.8,'中国食物成分表参考值（胡萝卜）'),
 (9,15,1.5,0.3,2.7,'中国食物成分表参考值（小白菜）'),
 (10,28,2.6,0.3,4.5,'中国食物成分表参考值（菠菜）'),
 (11,81,2.6,0.2,17.8,'中国食物成分表参考值（马铃薯）'),
 (12,40,1.1,0.2,9.0,'中国食物成分表参考值（洋葱）'),
 (13,24,1.5,0.2,4.6,'中国食物成分表参考值（卷心菜）'),
 (14,18,2.1,0.1,2.9,'中国食物成分表参考值（绿豆芽）'),
 (15,26,2.4,0.4,4.6,'中国食物成分表参考值（韭菜）'),
 (16,36,4.1,0.6,4.3,'中国食物成分表参考值（西兰花）'),
 (17,93,18.6,0.8,2.8,'中国食物成分表参考值（虾仁）'),
 (18,133,19.4,5.0,2.5,'中国食物成分表参考值（鸡胸脯肉）'),
 (19,112,4.0,1.2,22.8,'中国食物成分表参考值（鲜玉米）'),
 (20,280,8.5,1.5,61.9,'中国食物成分表参考值（生面条）'),
 (21,16,0.8,0.2,2.9,'中国食物成分表参考值（黄瓜）'),
 (22,27,1.5,0.2,6.0,'中国食物成分表参考值（水发木耳）'),
 (23,12,0.4,0.2,2.6,'中国食物成分表参考值（冬瓜）'),
 (24,13,1.2,0.1,2.1,'中国食物成分表参考值（鲜海带）'),
 (25,361,9.0,3.1,75.1,'中国食物成分表参考值（小米）'),
 (26,102,1.1,0.2,24.7,'中国食物成分表参考值（红薯）'),
 (27,31,2.0,0.4,5.7,'中国食物成分表参考值（四季豆）'),
 (28,24,2.7,0.1,4.1,'中国食物成分表参考值（白蘑菇）'),
 (29,17,1.5,0.1,3.2,'中国食物成分表参考值（大白菜）'),
 (30,338,0.8,0.2,83.7,'中国食物成分表参考值（干粉丝）'),
 (31,23,1.1,0.2,4.9,'中国食物成分表参考值（茄子）'),
 (32,22,1.0,0.2,5.4,'中国食物成分表参考值（青椒）'),
 (33,574,24.8,44.3,21.7,'中国食物成分表参考值（花生仁）'),
 (34,131,13.1,5.0,10.5,'中国食物成分表参考值（鲜毛豆）'),
 (35,57,1.9,0.2,12.4,'中国食物成分表参考值（山药）'),
 (36,47,1.9,0.2,11.5,'中国食物成分表参考值（莲藕）'),
 (37,568,9.3,59.0,0.0,'中国食物成分表参考值（五花肉）'),
 (38,24,2.1,0.2,4.6,'中国食物成分表参考值（菜花）'),
 (39,240,24.1,3.5,24.7,'中国食物成分表参考值（豆豉）'),
 (40,584,22.0,48.3,15.3,'中国食物成分表参考值（腊肠）'),
 (41,32,1.3,0.4,6.4,'中国食物成分表参考值（小米椒）'),
 (42,31,2.1,0.3,4.9,'中国食物成分表参考值（米醋）'),
 (43,16,0.7,0.1,4.0,'中国食物成分表参考值（白萝卜）'),
 (44,128,4.5,0.2,27.6,'中国食物成分表参考值（大蒜）'),
 (45,27,1.6,0.3,5.0,'中国食物成分表参考值（小葱）'),
 (46,32,2.4,0.4,6.0,'中国食物成分表参考值（金针菇）'),
 (47,250,26.7,1.1,44.1,'中国食物成分表参考值（干紫菜）'),
 (48,54,3.0,3.2,3.4,'中国食物成分表参考值（牛奶）'),
 (49,377,15.0,6.7,61.6,'中国食物成分表参考值（燕麦）'),
 (50,28,1.3,0.4,6.4,'中国食物成分表参考值（红椒）'),
 (51,298,15.0,12.0,57.0,'中国食物成分表参考值（干辣椒）'),
 (52,227,7.0,9.0,29.0,'中国食物成分表参考值（包子）'),
 (53,388,6.9,17.6,51.0,'中国食物成分表参考值（油条）'),
 (54,31,3.0,1.6,1.2,'中国食物成分表参考值（无糖豆浆）'),
 (55,346,7.0,1.0,78.0,'中国食物成分表参考值（干米线）');