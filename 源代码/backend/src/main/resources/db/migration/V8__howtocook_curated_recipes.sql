-- Reviewed adaptations of HowToCook recipes at revision 58c1b9af7900a9489c340bca39ef94a9a62314b1 (Unlicense).
-- Original calorie strings are display-only source references. Pantry grams for
-- items originally given as pieces/ml are practical estimates, documented below.
INSERT INTO ingredient (id, name) VALUES
 (43,'白萝卜'),(44,'大蒜'),(45,'小葱'),(46,'金针菇'),(47,'紫菜'),
 (48,'牛奶'),(49,'燕麦'),(50,'红椒'),(51,'干辣椒');
INSERT INTO cookware (id, name) VALUES (4,'蒸锅');

INSERT INTO recipe (id, title, minutes, intro) VALUES
 (22,'白萝卜丝清汤',12,'白萝卜切细丝煮至软透，出锅前再调味。'),
 (23,'清炒花菜',18,'花菜先焯再炒，最后少量加水焖至熟透。'),
 (24,'蒜蓉西兰花',18,'西兰花焯熟，淋上热蒜蓉汁。'),
 (25,'凉拌豆腐',15,'豆腐焯水后沥干，拌入葱蒜和调味汁。'),
 (26,'凉拌金针菇',15,'金针菇煮熟沥干后，加葱蒜与少量醋拌匀。'),
 (27,'清蒸南瓜',22,'南瓜切厚片蒸至能用筷子轻松穿透。'),
 (28,'紫菜蛋花汤',20,'紫菜煮开后淋入打散的蛋液，煮至蛋花凝固。'),
 (29,'牛奶燕麦配煎蛋',15,'燕麦煮软后加入牛奶，另煎熟鸡蛋搭配。'),
 (30,'酸辣土豆丝',20,'土豆丝冲洗沥干，配青红椒和少量醋快炒至熟。'),
 (31,'蒸水蛋',18,'鸡蛋与温水搅匀、去泡后蒸至中心凝固。');

INSERT INTO recipe_tool (recipe_id, tool_id) VALUES
 (22,2),(23,1),(24,1),(25,2),(26,2),(27,4),(28,2),(29,2),(29,1),(30,1),(31,4);

INSERT INTO recipe_item (recipe_id, ingredient_id, grams_per_person, role) VALUES
 (22,43,100,'CORE'),
 (23,38,150,'CORE'),(23,44,5,'SEASONING'),
 (24,16,100,'CORE'),(24,44,6,'SEASONING'),
 (25,4,250,'CORE'),(25,45,10,'SUPPORT'),(25,44,8,'SEASONING'),(25,42,5,'SEASONING'),
 (26,46,150,'CORE'),(26,45,5,'SUPPORT'),(26,44,8,'SEASONING'),(26,42,10,'SEASONING'),
 (27,7,150,'CORE'),
 (28,47,10,'CORE'),(28,2,100,'CORE'),
 (29,48,280,'CORE'),(29,49,40,'CORE'),(29,2,50,'SUPPORT'),
 (30,11,240,'CORE'),(30,32,50,'SUPPORT'),(30,50,50,'SUPPORT'),
 (30,51,5,'SEASONING'),(30,44,10,'SEASONING'),(30,45,5,'SEASONING'),(30,42,10,'SEASONING'),
 (31,2,100,'CORE');

INSERT INTO recipe_step (recipe_id, position_no, instruction) VALUES
 (22,1,'白萝卜去皮洗净，切成细丝；粗细尽量均匀。'),
 (22,2,'汤锅加水，放入萝卜丝，大火煮开。'),
 (22,3,'转中小火继续煮约五至八分钟，至萝卜丝软透、呈半透明状。'),
 (22,4,'关火前按口味少量加盐或白胡椒粉，搅匀后盛出。'),
 (23,1,'花菜洗净掰成小朵，粗茎切薄片；大蒜切片。'),
 (23,2,'炒锅加水烧开，花菜焯约两至三分钟后捞出沥干。'),
 (23,3,'倒掉锅中水，擦干锅底，加入少量油，将蒜片炒出香味。'),
 (23,4,'加入花菜翻炒约两分钟，沿锅边加少量水，盖锅焖至花菜熟透。'),
 (23,5,'开盖按口味少量加盐，翻匀后盛出。'),
 (24,1,'西兰花掰成小朵洗净，大蒜去皮切末。'),
 (24,2,'炒锅加水烧开，放入西兰花煮约两至三分钟，至熟而仍有口感，捞出沥干装盘。'),
 (24,3,'倒掉锅中水，擦干锅底，加入少量油，小火炒香蒜末。'),
 (24,4,'加入少量生抽和水，将蒜蓉汁煮开，淋在西兰花上；蚝油可按口味少量加入。'),
 (25,1,'豆腐切成约两厘米的小块；小葱和大蒜洗净切末。'),
 (25,2,'汤锅加水烧开，放入豆腐煮约两分钟，捞出沥干并稍放凉。'),
 (25,3,'把葱末、蒜末与少量生抽和香油拌成调味汁；喜欢酸味可少量加入米醋。'),
 (25,4,'将调味汁淋在豆腐上，轻轻拌匀后食用；可按口味另加少量辣椒油。'),
 (26,1,'金针菇切去根部，掰散洗净；小葱和大蒜切末。'),
 (26,2,'汤锅加水烧开，放入金针菇煮至完全熟透，捞出沥干并放凉。'),
 (26,3,'将少量生抽、米醋和蒜末调匀，淋在金针菇上。'),
 (26,4,'撒上葱花，轻轻拌匀；喜欢辣味可另加少量辣椒油。'),
 (27,1,'南瓜外皮洗净，去除瓜瓤和籽，切成厚度约两厘米的片。'),
 (27,2,'蒸锅加足量水，把南瓜片平铺在盘中，水开后放入蒸锅。'),
 (27,3,'盖锅蒸约十五至二十分钟，直至筷子能轻松穿透南瓜。'),
 (27,4,'关火后小心取出盘子，稍凉即可食用。'),
 (28,1,'干紫菜用清水泡开，洗净沥干；鸡蛋去壳打散。'),
 (28,2,'汤锅加水煮开，放入紫菜继续煮约三分钟。'),
 (28,3,'转小火，缓缓倒入蛋液，待蛋花凝固并煮熟。'),
 (28,4,'按口味少量加盐，喜欢葱香可撒葱花，关火盛出。'),
 (29,1,'燕麦按包装要求用水煮至软熟，沥去多余的水。'),
 (29,2,'将牛奶加入燕麦中，轻轻加热至温热，不要让锅中溢出。'),
 (29,3,'另用炒锅加少量油，打入鸡蛋，煎至蛋白和蛋黄凝固。'),
 (29,4,'把牛奶燕麦和煎蛋分别装盘；可按个人口味搭配水果。'),
 (30,1,'土豆去皮切细丝，清水冲洗表面淀粉后充分沥干。'),
 (30,2,'青椒、红椒切丝；小葱切段，大蒜切末，干辣椒切小段。'),
 (30,3,'炒锅加少量油，小火炒香葱蒜和干辣椒，再加入青红椒翻炒。'),
 (30,4,'加入土豆丝，持续翻炒至熟透且仍有脆感。'),
 (30,5,'沿锅边少量淋入米醋和生抽，按口味少量加盐，快速翻匀后出锅。'),
 (31,1,'鸡蛋去壳打入碗中，充分打散；加入约一点五倍蛋液体积的温水。'),
 (31,2,'轻轻搅匀后撇去表面泡沫，盖上盘子避免蒸汽水滴落入。'),
 (31,3,'蒸锅加水烧开，放入蛋液碗，转中小火蒸至中心完全凝固。'),
 (31,4,'关火后小心取出，稍放凉，按口味加少量葱花或调味汁。');

CREATE TABLE recipe_source (
    recipe_id INT PRIMARY KEY,
    platform VARCHAR(40) NOT NULL,
    author VARCHAR(80) NOT NULL,
    source_path VARCHAR(300) NOT NULL,
    source_revision VARCHAR(40) NOT NULL,
    original_calories VARCHAR(80),
    source_note VARCHAR(240) NOT NULL,
    FOREIGN KEY (recipe_id) REFERENCES recipe(id)
);

INSERT INTO recipe_source (recipe_id, platform, author, source_path, source_revision, original_calories, source_note) VALUES
 (22,'GitHub · HowToCook','HowToCook 社区','dishes/soup/白萝卜丝清汤.md','58c1b9af7900a9489c340bca39ef94a9a62314b1','65 大卡','原文每份供两人食用；本项目按每人白萝卜100克登记，调味料按口味少量使用。'),
 (23,'GitHub · HowToCook','HowToCook 社区','dishes/vegetable_dish/清炒花菜.md','58c1b9af7900a9489c340bca39ef94a9a62314b1','211 大卡','原文每份供两人食用；本项目按每人花菜150克登记。大蒜克数由瓣数估算。'),
 (24,'GitHub · HowToCook','HowToCook 社区','dishes/vegetable_dish/蒜蓉西兰花.md','58c1b9af7900a9489c340bca39ef94a9a62314b1','187 大卡','原文每份供两人食用；本项目按每人西兰花100克登记。大蒜克数由瓣数估算。'),
 (25,'GitHub · HowToCook','HowToCook 社区','dishes/vegetable_dish/凉拌豆腐.md','58c1b9af7900a9489c340bca39ef94a9a62314b1','343 大卡','原文为一人份；大蒜克数由瓣数估算。醋和辣椒油按口味使用。'),
 (26,'GitHub · HowToCook','HowToCook 社区','dishes/vegetable_dish/凉拌金针菇.md','58c1b9af7900a9489c340bca39ef94a9a62314b1','163 大卡','原文为一人份；大蒜克数由瓣数估算，金针菇做法调整为煮至完全熟透。'),
 (27,'GitHub · HowToCook','HowToCook 社区','dishes/vegetable_dish/清蒸南瓜.md','58c1b9af7900a9489c340bca39ef94a9a62314b1','80 大卡','原文300克供一至两人；本项目按两人份换算为每人150克。'),
 (28,'GitHub · HowToCook','HowToCook 社区','dishes/soup/紫菜蛋花汤.md','58c1b9af7900a9489c340bca39ef94a9a62314b1','217 大卡','原文为一人份、两个鸡蛋；本项目按鸡蛋100克估算。'),
 (29,'GitHub · HowToCook','HowToCook 社区','dishes/breakfast/牛奶燕麦.md','58c1b9af7900a9489c340bca39ef94a9a62314b1','421 大卡','原文每人牛奶280毫升、燕麦40克、鸡蛋一个；本项目将牛奶按280克、鸡蛋按50克估算。'),
 (30,'GitHub · HowToCook','HowToCook 社区','dishes/vegetable_dish/酸辣土豆丝.md','58c1b9af7900a9489c340bca39ef94a9a62314b1','374 大卡','原文土豆每份240克；青红椒、大蒜等个数换算为常见重量，陈醋改用现有目录的米醋。'),
 (31,'GitHub · HowToCook','HowToCook 社区','dishes/breakfast/蒸水蛋.md','58c1b9af7900a9489c340bca39ef94a9a62314b1','143 大卡','原文用两个鸡蛋；本项目按100克估算，并以蒸至中心凝固作为完成标准。');

INSERT INTO recipe_knowledge (recipe_id, kind, keywords, source_ref) VALUES
 (22,'SOUP','汤,喝汤,热汤,白萝卜,快手','HowToCook@58c1b9a'),
 (23,'STIR_FRY','炒菜,花菜,蒜香','HowToCook@58c1b9a'),
 (24,'STIR_FRY','炒菜,西兰花,蒜香','HowToCook@58c1b9a'),
 (25,'BOIL','凉拌,豆腐,蒜香','HowToCook@58c1b9a'),
 (26,'BOIL','凉拌,金针菇,酸味','HowToCook@58c1b9a'),
 (27,'STEAM','清蒸,南瓜,蒸菜','HowToCook@58c1b9a'),
 (28,'SOUP','汤,喝汤,热汤,紫菜,鸡蛋','HowToCook@58c1b9a'),
 (29,'PORRIDGE','早餐,燕麦,牛奶,煎蛋','HowToCook@58c1b9a'),
 (30,'STIR_FRY','炒菜,酸辣,土豆,青椒','HowToCook@58c1b9a'),
 (31,'STEAM','早餐,蒸蛋,鸡蛋','HowToCook@58c1b9a');
