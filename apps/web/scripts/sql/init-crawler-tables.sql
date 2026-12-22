-- ==========================================
-- 数据采集模块数据库表
-- ==========================================

-- 创建采集任务表
CREATE TABLE IF NOT EXISTS crawler_tasks (
    id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(256) NOT NULL,
    target_url TEXT NOT NULL,
    task_type VARCHAR(50) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pending',
    config JSONB,
    result_count INTEGER NOT NULL DEFAULT 0,
    error TEXT,
    created_by VARCHAR(128) NOT NULL,
    started_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE
);

-- 创建索引
CREATE INDEX IF NOT EXISTS crawler_tasks_status_idx ON crawler_tasks(status);
CREATE INDEX IF NOT EXISTS crawler_tasks_type_idx ON crawler_tasks(task_type);
CREATE INDEX IF NOT EXISTS crawler_tasks_created_by_idx ON crawler_tasks(created_by);
CREATE INDEX IF NOT EXISTS crawler_tasks_created_at_idx ON crawler_tasks(created_at);

-- 创建采集结果表
CREATE TABLE IF NOT EXISTS crawler_results (
    id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
    task_id VARCHAR(36) NOT NULL,
    url TEXT NOT NULL,
    title VARCHAR(512),
    content TEXT,
    data JSONB,
    images JSONB,
    metadata JSONB,
    crawled_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT crawler_results_task_id_fkey FOREIGN KEY (task_id) REFERENCES crawler_tasks(id) ON DELETE CASCADE
);

-- 创建索引
CREATE INDEX IF NOT EXISTS crawler_results_task_id_idx ON crawler_results(task_id);
CREATE INDEX IF NOT EXISTS crawler_results_crawled_at_idx ON crawler_results(crawled_at);

-- 添加注释
COMMENT ON TABLE crawler_tasks IS '数据采集任务表';
COMMENT ON COLUMN crawler_tasks.task_type IS '任务类型：product,article,social,api等';
COMMENT ON COLUMN crawler_tasks.status IS '状态：pending,running,completed,failed';
COMMENT ON TABLE crawler_results IS '数据采集结果表';
