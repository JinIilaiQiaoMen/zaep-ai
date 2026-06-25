-- ==========================================
-- 数据分析模块表结构初始化脚本
-- ==========================================

-- 创建数据源表
CREATE TABLE IF NOT EXISTS data_sources (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(128) NOT NULL,
  type VARCHAR(20) NOT NULL, -- file, feishu
  description TEXT,
  -- 文件类型相关
  file_name VARCHAR(256),
  file_path TEXT,
  file_size INTEGER,
  file_type VARCHAR(20),
  -- 飞书表格相关
  feishu_spreadsheet_url TEXT,
  feishu_spreadsheet_id VARCHAR(128),
  feishu_sheet_id VARCHAR(128),
  feishu_app_id VARCHAR(64),
  feishu_app_secret VARCHAR(128),
  -- 数据信息
  row_count INTEGER DEFAULT 0,
  column_count INTEGER DEFAULT 0,
  columns JSONB,
  data JSONB,
  -- 状态
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  error_message TEXT,
  last_sync_at TIMESTAMP WITH TIME ZONE,
  -- 元数据
  metadata JSONB,
  created_by VARCHAR(128) NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE
);

-- 创建索引
CREATE INDEX IF NOT EXISTS data_sources_type_idx ON data_sources(type);
CREATE INDEX IF NOT EXISTS data_sources_status_idx ON data_sources(status);
CREATE INDEX IF NOT EXISTS data_sources_created_by_idx ON data_sources(created_by);
CREATE INDEX IF NOT EXISTS data_sources_created_at_idx ON data_sources(created_at);

-- 创建分析报告表
CREATE TABLE IF NOT EXISTS analysis_reports (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  data_source_id VARCHAR(36) NOT NULL,
  title VARCHAR(256) NOT NULL,
  type VARCHAR(32) NOT NULL, -- overview, trend, comparison, prediction
  -- 分析配置
  config JSONB,
  -- 分析结果
  summary TEXT,
  insights JSONB,
  charts JSONB,
  -- 元数据
  metadata JSONB,
  created_by VARCHAR(128) NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE
);

-- 创建索引
CREATE INDEX IF NOT EXISTS analysis_reports_data_source_id_idx ON analysis_reports(data_source_id);
CREATE INDEX IF NOT EXISTS analysis_reports_type_idx ON analysis_reports(type);
CREATE INDEX IF NOT EXISTS analysis_reports_created_at_idx ON analysis_reports(created_at);

-- 添加注释
COMMENT ON TABLE data_sources IS '数据分析模块 - 数据源表';
COMMENT ON TABLE analysis_reports IS '数据分析模块 - 分析报告表';

COMMENT ON COLUMN data_sources.type IS '数据源类型: file(文件上传), feishu(飞书表格)';
COMMENT ON COLUMN data_sources.status IS '状态: pending(待处理), parsing(解析中), ready(就绪), error(错误)';
COMMENT ON COLUMN analysis_reports.type IS '分析类型: overview(概览), trend(趋势), comparison(对比), prediction(预测)';
