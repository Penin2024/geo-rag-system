-- H2 Demo Data for GeoLog

-- Demo users (password = "123456" BCrypt encoded)
INSERT INTO sys_user (username, password, real_name, email, role, status) VALUES
('admin', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', '系统管理员', 'admin@geolog.com', 'ADMIN', 'ACTIVE'),
('zhangw', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', '张伟', 'zhang@petro.com', 'USER', 'ACTIVE'),
('liuy', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', '刘洋', 'liu@petro.com', 'USER', 'ACTIVE'),
('wangh', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', '王辉', 'wang@petro.com', 'USER', 'DISABLED'),
('chenm', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', '陈明', 'chen@petro.com', 'USER', 'ACTIVE');

-- Categories
INSERT INTO kb_category (id, name, parent_id, sort_order) VALUES
(1, '录井规范', NULL, 1),
(2, '中石化标准', 1, 1),
(3, '中石油标准', 1, 2),
(4, '术语词汇', NULL, 2),
(5, '日报规则', NULL, 3),
(6, '报告编写', NULL, 4);

-- Config
INSERT INTO sys_config (config_key, config_value) VALUES
('demo-mode', 'true'),
('allow-register', 'false'),
('llm-provider', 'DeepSeek');
