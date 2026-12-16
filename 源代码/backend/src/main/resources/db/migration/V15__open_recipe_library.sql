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

