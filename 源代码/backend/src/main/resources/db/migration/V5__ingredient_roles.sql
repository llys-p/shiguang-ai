-- 区分菜谱食材角色：CORE 核心食材 / SUPPORT 辅助食材 / SEASONING 常备调味料
ALTER TABLE recipe_item ADD COLUMN role VARCHAR(10) NOT NULL DEFAULT 'CORE';

-- 辅助食材：搭配、增色、口感的非主角食材
UPDATE recipe_item SET role='SUPPORT' WHERE
    (recipe_id=9  AND ingredient_id=19) OR  -- 鸡胸肉玉米焖饭：玉米
    (recipe_id=10 AND ingredient_id=22) OR  -- 黄瓜木耳拌面：黑木耳
    (recipe_id=14 AND ingredient_id=30) OR  -- 白菜炖粉丝：粉丝
    (recipe_id=15 AND ingredient_id=32) OR  -- 青椒焖茄子：青椒
    (recipe_id=19 AND ingredient_id=8)  OR  -- 腊肠胡萝卜饭：胡萝卜
    (recipe_id=21 AND ingredient_id=10);    -- 香菇菠菜豆腐汤：菠菜

-- 常备调味料：默认家庭常备，缺失不阻塞制作，仅提示
UPDATE recipe_item SET role='SEASONING' WHERE
    recipe_id=18 AND ingredient_id=39;       -- 豆豉五花肉炒菜花：豆豉
