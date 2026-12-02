-- Curated navigation metadata for the project's own, verified recipe catalog.
-- Ingredient amounts, tools, flavor variants and instructions remain in their
-- normalized recipe tables; no nutrition or medical claims are stored here.
CREATE TABLE recipe_knowledge (
    recipe_id INT PRIMARY KEY,
    kind VARCHAR(24) NOT NULL,
    keywords VARCHAR(180) NOT NULL,
    source_ref VARCHAR(40) NOT NULL,
    FOREIGN KEY (recipe_id) REFERENCES recipe(id)
);

INSERT INTO recipe_knowledge (recipe_id, kind, keywords, source_ref) VALUES
 (1,'STIR_FRY','炒菜,快手,家常,番茄,鸡蛋','V2__seed_menu'),
 (2,'SOUP','汤,喝汤,热汤,香菇,豆腐','V2__seed_menu'),
 (3,'RICE','饭,米饭,焖饭,一锅饭,南瓜','V2__seed_menu'),
 (4,'STIR_FRY','炒菜,快手,西葫芦,鸡蛋','V2__seed_menu'),
 (5,'SOUP','汤,喝汤,热汤,青菜,豆腐,快手','V2__seed_menu'),
 (6,'STIR_FRY','炒菜,土豆,洋葱','V4__expand_pantry_catalog'),
 (7,'STIR_FRY','炒菜,快手,豆芽,韭菜','V4__expand_pantry_catalog'),
 (8,'STIR_FRY','炒菜,西兰花,虾仁','V4__expand_pantry_catalog'),
 (9,'RICE','饭,米饭,焖饭,一锅饭,鸡胸肉,玉米','V4__expand_pantry_catalog'),
 (10,'NOODLE','面,面条,拌面,黄瓜,木耳','V4__expand_pantry_catalog'),
 (11,'SOUP','汤,喝汤,热汤,冬瓜,海带','V4__expand_pantry_catalog'),
 (12,'PORRIDGE','粥,小米粥,红薯,热粥','V4__expand_pantry_catalog'),
 (13,'BRAISE','焖菜,四季豆,蘑菇','V4__expand_pantry_catalog'),
 (14,'BRAISE','炖菜,白菜,粉丝','V4__expand_pantry_catalog'),
 (15,'BRAISE','焖菜,茄子,青椒','V4__expand_pantry_catalog'),
 (16,'BOIL','煮菜,毛豆,花生','V4__expand_pantry_catalog'),
 (17,'SOUP','汤,喝汤,热汤,山药,莲藕','V4__expand_pantry_catalog'),
 (18,'STIR_FRY','炒菜,菜花,五花肉,豆豉','V4__expand_pantry_catalog'),
 (19,'RICE','饭,米饭,焖饭,一锅饭,腊肠,胡萝卜','V4__expand_pantry_catalog'),
 (20,'STIR_FRY','炒菜,快手,卷心菜','V4__expand_pantry_catalog'),
 (21,'SOUP','汤,喝汤,热汤,香菇,菠菜,豆腐','V4__expand_pantry_catalog');
