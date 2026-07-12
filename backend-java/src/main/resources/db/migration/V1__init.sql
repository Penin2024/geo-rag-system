-- V1: Initial schema for GeoLog Q&A System

CREATE TABLE sys_user (
    id BIGSERIAL PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    real_name VARCHAR(50),
    email VARCHAR(100),
    role VARCHAR(20) NOT NULL DEFAULT 'USER',
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP
);

CREATE TABLE sys_login_log (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT REFERENCES sys_user(id),
    ip VARCHAR(50),
    login_time TIMESTAMP NOT NULL DEFAULT NOW(),
    user_agent VARCHAR(500)
);

CREATE TABLE kb_category (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    parent_id BIGINT REFERENCES kb_category(id),
    sort_order INT DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE kb_document (
    id BIGSERIAL PRIMARY KEY,
    title VARCHAR(500) NOT NULL,
    category_id BIGINT REFERENCES kb_category(id),
    file_path VARCHAR(500),
    file_type VARCHAR(20),
    file_size BIGINT,
    chunk_count INT,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    upload_by BIGINT REFERENCES sys_user(id),
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE kb_chunk (
    id BIGSERIAL PRIMARY KEY,
    document_id BIGINT NOT NULL REFERENCES kb_document(id) ON DELETE CASCADE,
    chunk_index INT NOT NULL,
    content TEXT NOT NULL,
    chunk_hash VARCHAR(64),
    token_count INT,
    chroma_id VARCHAR(100),
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE kb_term (
    id BIGSERIAL PRIMARY KEY,
    term_cn VARCHAR(200) NOT NULL,
    term_en VARCHAR(200),
    abbreviation VARCHAR(50),
    category VARCHAR(50),
    definition TEXT,
    synonyms TEXT,
    source_doc_id BIGINT REFERENCES kb_document(id),
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE dr_template (
    id BIGSERIAL PRIMARY KEY,
    template_name VARCHAR(200) NOT NULL,
    description TEXT,
    source_file VARCHAR(500),
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE dr_field_rule (
    id BIGSERIAL PRIMARY KEY,
    template_id BIGINT NOT NULL REFERENCES dr_template(id) ON DELETE CASCADE,
    field_name VARCHAR(200) NOT NULL,
    field_type VARCHAR(50),
    unit VARCHAR(50),
    min_value VARCHAR(50),
    max_value VARCHAR(50),
    fill_rule TEXT,
    is_required BOOLEAN DEFAULT FALSE
);

CREATE TABLE qa_record (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT REFERENCES sys_user(id),
    username VARCHAR(50),
    question TEXT NOT NULL,
    answer TEXT,
    intent_type VARCHAR(50),
    confidence_score DOUBLE PRECISION,
    sub_questions TEXT,
    kg_path TEXT,
    retrieval_sources TEXT,
    latency_ms INT,
    feedback VARCHAR(20),
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE qa_feedback (
    id BIGSERIAL PRIMARY KEY,
    qa_record_id BIGINT NOT NULL REFERENCES qa_record(id) ON DELETE CASCADE,
    user_id BIGINT REFERENCES sys_user(id),
    rating INT,
    comment TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE sys_config (
    id BIGSERIAL PRIMARY KEY,
    config_key VARCHAR(100) NOT NULL UNIQUE,
    config_value VARCHAR(500),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE sys_audit_log (
    id BIGSERIAL PRIMARY KEY,
    username VARCHAR(50),
    action VARCHAR(100),
    detail VARCHAR(500),
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_qa_record_user_id ON qa_record(user_id);
CREATE INDEX idx_qa_record_created_at ON qa_record(created_at);
CREATE INDEX idx_kb_document_status ON kb_document(status);
CREATE INDEX idx_kb_term_category ON kb_term(category);

-- Demo data
INSERT INTO sys_user (username, password, real_name, email, role, status) VALUES
('admin', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', '系统管理员', 'admin@geolog.com', 'ADMIN', 'ACTIVE'),
('zhangw', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', '张伟', 'zhang@petro.com', 'USER', 'ACTIVE'),
('liuy', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', '刘洋', 'liu@petro.com', 'USER', 'ACTIVE'),
('wangh', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', '王辉', 'wang@petro.com', 'USER', 'DISABLED'),
('chenm', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', '陈明', 'chen@petro.com', 'USER', 'ACTIVE');

INSERT INTO kb_category (id, name, parent_id, sort_order) VALUES
(1, '录井规范', NULL, 1),
(2, '中石化标准', 1, 1),
(3, '中石油标准', 1, 2),
(4, '术语词汇', NULL, 2),
(5, '日报规则', NULL, 3),
(6, '报告编写', NULL, 4);

INSERT INTO sys_config (config_key, config_value) VALUES
('demo-mode', 'true'),
('allow-register', 'false'),
('llm-provider', 'DeepSeek');
