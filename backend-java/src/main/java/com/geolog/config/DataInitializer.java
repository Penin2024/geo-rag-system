package com.geolog.config;

import org.springframework.boot.CommandLineRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class DataInitializer implements CommandLineRunner {

    private final JdbcTemplate jdbc;

    // Verified BCrypt hash for "123456" (compatible with Spring Security BCryptPasswordEncoder)
    private static final String DEMO_PASSWORD_HASH = "$2a$10$lVFQouqvtD1qqMuAcsaqmO04f/BqDLWSSPnEIQOCStc5pNS8skExu";

    public DataInitializer(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void run(String... args) {
        Integer count = jdbc.queryForObject("SELECT COUNT(*) FROM sys_user", Integer.class);
        boolean isFirstInit = (count == null || count == 0);

        if (isFirstInit) {
            // Demo users
            jdbc.update("INSERT INTO sys_user (username, password, real_name, email, role, status) VALUES " +
                    "('admin', ?, '系统管理员', 'admin@geolog.com', 'ADMIN', 'ACTIVE')," +
                    "('zhangw', ?, '张伟', 'zhang@petro.com', 'USER', 'ACTIVE')," +
                    "('liuy', ?, '刘洋', 'liu@petro.com', 'USER', 'ACTIVE')," +
                    "('wangh', ?, '王辉', 'wang@petro.com', 'USER', 'DISABLED')," +
                    "('chenm', ?, '陈明', 'chen@petro.com', 'USER', 'ACTIVE')",
                    DEMO_PASSWORD_HASH, DEMO_PASSWORD_HASH, DEMO_PASSWORD_HASH,
                    DEMO_PASSWORD_HASH, DEMO_PASSWORD_HASH);

            // Categories
            jdbc.update("INSERT INTO kb_category (id, name, parent_id, sort_order) VALUES " +
                    "(1, '录井规范', NULL, 1)," +
                    "(2, '中石化标准', 1, 1)," +
                    "(3, '中石油标准', 1, 2)," +
                    "(4, '术语词汇', NULL, 2)," +
                    "(5, '日报规则', NULL, 3)," +
                    "(6, '报告编写', NULL, 4)");

            // Config
            jdbc.update("INSERT INTO sys_config (config_key, config_value) VALUES " +
                    "('demo-mode', 'true')," +
                    "('allow-register', 'false')," +
                    "('llm-provider', 'DeepSeek')");
        } else {
            // Always ensure demo user passwords are correct (non-destructive UPDATE)
            jdbc.update("UPDATE sys_user SET password = ? WHERE username = 'admin'", DEMO_PASSWORD_HASH);
            jdbc.update("UPDATE sys_user SET password = ? WHERE username = 'zhangw'", DEMO_PASSWORD_HASH);
            jdbc.update("UPDATE sys_user SET password = ? WHERE username = 'liuy'", DEMO_PASSWORD_HASH);
            jdbc.update("UPDATE sys_user SET password = ? WHERE username = 'wangh'", DEMO_PASSWORD_HASH);
            jdbc.update("UPDATE sys_user SET password = ? WHERE username = 'chenm'", DEMO_PASSWORD_HASH);
        }
    }
}
