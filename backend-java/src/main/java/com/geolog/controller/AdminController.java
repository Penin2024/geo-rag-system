package com.geolog.controller;

import com.geolog.dto.ApiResponse;
import com.geolog.entity.KbDocument;
import com.geolog.entity.QaRecord;
import com.geolog.entity.SysAuditLog;
import com.geolog.entity.SysConfig;
import com.geolog.entity.SysUser;
import com.geolog.repository.KbDocumentRepository;
import com.geolog.repository.QaRecordRepository;
import com.geolog.repository.SysAuditLogRepository;
import com.geolog.repository.SysConfigRepository;
import com.geolog.repository.SysUserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.*;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/v1/admin")
public class AdminController {

    private static final Logger log = LoggerFactory.getLogger(AdminController.class);

    private final SysUserRepository userRepo;
    private final SysConfigRepository configRepo;
    private final SysAuditLogRepository auditRepo;
    private final QaRecordRepository qaRepo;
    private final KbDocumentRepository docRepo;

    public AdminController(SysUserRepository userRepo, SysConfigRepository configRepo,
                          SysAuditLogRepository auditRepo, QaRecordRepository qaRepo,
                          KbDocumentRepository docRepo) {
        this.userRepo = userRepo;
        this.configRepo = configRepo;
        this.auditRepo = auditRepo;
        this.qaRepo = qaRepo;
        this.docRepo = docRepo;
    }

    // -- Users --

    @GetMapping("/users")
    public ResponseEntity<ApiResponse<List<SysUser>>> users(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String role,
            @RequestParam(required = false) String status) {

        List<SysUser> all = userRepo.findAll();
        if (keyword != null && !keyword.isEmpty()) {
            String kw = keyword.toLowerCase();
            all = all.stream().filter(u ->
                u.getUsername().toLowerCase().contains(kw) ||
                (u.getRealName() != null && u.getRealName().toLowerCase().contains(kw))
            ).toList();
        }
        if (role != null && !role.isEmpty() && !"all".equals(role)) {
            all = all.stream().filter(u -> role.equalsIgnoreCase(u.getRole())).toList();
        }
        if (status != null && !status.isEmpty() && !"all".equals(status)) {
            all = all.stream().filter(u -> status.equalsIgnoreCase(u.getStatus())).toList();
        }
        return ResponseEntity.ok(ApiResponse.success(all));
    }

    @PutMapping("/users/{id}/status")
    public ResponseEntity<ApiResponse<Map<String, String>>> toggleStatus(@PathVariable Long id, @RequestBody Map<String, String> body, Authentication auth) {
        SysUser user = userRepo.findById(id).orElse(null);
        if (user == null) return ResponseEntity.ok(ApiResponse.error(40401, "用户不存在"));

        String currentUsername = auth.getName();
        if (user.getUsername().equals(currentUsername)) {
            return ResponseEntity.ok(ApiResponse.error(40006, "不能禁用自己的账号"));
        }

        String newStatus = body.get("status");
        user.setStatus(newStatus);
        userRepo.save(user);

        // Audit log
        saveAuditLog(currentUsername, "用户管理",
                (newStatus != null && newStatus.equals("DISABLED") ? "禁用" : "启用") + "用户: " + user.getUsername());

        return ResponseEntity.ok(ApiResponse.success(Map.of("status", user.getStatus())));
    }

    // -- Config --

    @GetMapping("/config")
    public ResponseEntity<ApiResponse<Map<String, String>>> getConfig() {
        Map<String, String> config = new LinkedHashMap<>();
        for (String key : List.of("demo-mode", "allow-register", "llm-provider")) {
            configRepo.findByConfigKey(key).ifPresentOrElse(
                    c -> config.put(camelCase(key), c.getConfigValue()),
                    () -> config.put(camelCase(key), "false")
            );
        }
        return ResponseEntity.ok(ApiResponse.success(config));
    }

    @PutMapping("/config")
    public ResponseEntity<ApiResponse<Map<String, String>>> updateConfig(@RequestBody Map<String, String> body, Authentication auth) {
        for (Map.Entry<String, String> entry : body.entrySet()) {
            String key = kebabCase(entry.getKey());
            String value = entry.getValue();

            configRepo.findByConfigKey(key).ifPresentOrElse(c -> {
                c.setConfigValue(value);
                c.setUpdatedAt(LocalDateTime.now());
                configRepo.save(c);
            }, () -> {
                SysConfig c = new SysConfig();
                c.setConfigKey(key);
                c.setConfigValue(value);
                configRepo.save(c);
            });

            saveAuditLog(auth != null ? auth.getName() : "system", "配置修改",
                    key + " → " + value);
        }
        return ResponseEntity.ok(ApiResponse.success(Map.of("status", "ok")));
    }

    // -- Audit Logs --

    @GetMapping("/audit-logs")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> auditLogs() {
        List<SysAuditLog> logs = auditRepo.findAllByOrderByCreatedAtDesc(PageRequest.of(0, 50));
        List<Map<String, Object>> data = logs.stream().map(l -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("time", l.getCreatedAt() != null ? l.getCreatedAt().toString().replace("T", " ") : "");
            m.put("user", l.getUsername());
            m.put("action", l.getAction());
            m.put("detail", l.getDetail());
            return m;
        }).collect(Collectors.toList());
        return ResponseEntity.ok(ApiResponse.success(data));
    }

    // -- QA Records Management --

    @GetMapping("/qa-records")
    public ResponseEntity<ApiResponse<Map<String, Object>>> qaRecords(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String username,
            @RequestParam(required = false) String intentType,
            @RequestParam(required = false) String dateFrom,
            @RequestParam(required = false) String dateTo) {

        LocalDateTime from = parseDate(dateFrom, true);
        LocalDateTime to = parseDate(dateTo, false);

        var result = qaRepo.findAllWithFilters(keyword, username, intentType, from, to,
                org.springframework.data.domain.PageRequest.of(page, size));

        return ResponseEntity.ok(ApiResponse.success(Map.of(
                "list", result.getContent(), "total", result.getTotalElements(), "page", page)));
    }

    @GetMapping("/qa-stats")
    public ResponseEntity<ApiResponse<Map<String, Object>>> qaStats() {
        long total = qaRepo.count();
        LocalDateTime todayStart = LocalDateTime.now().with(LocalTime.MIN);
        LocalDateTime weekStart = LocalDateTime.now().with(java.time.DayOfWeek.MONDAY).with(LocalTime.MIN);
        LocalDateTime monthStart = LocalDateTime.now().withDayOfMonth(1).with(LocalTime.MIN);

        long todayCount = qaRepo.countByCreatedAtAfter(todayStart);
        long weekCount = qaRepo.countByCreatedAtAfter(weekStart);
        long monthCount = qaRepo.countByCreatedAtAfter(monthStart);
        long activeUsers = qaRepo.countDistinctUsersSince(monthStart);
        Double avgConf = qaRepo.avgConfidence();
        List<Object[]> intentDist = qaRepo.countByIntent();
        List<Object[]> hotQuestions = qaRepo.findHotQuestions(
                org.springframework.data.domain.PageRequest.of(0, 10));

        return ResponseEntity.ok(ApiResponse.success(Map.of(
                "total", total,
                "todayCount", todayCount,
                "weekCount", weekCount,
                "monthCount", monthCount,
                "activeUsers", activeUsers,
                "avgConfidence", avgConf != null ? Math.round(avgConf * 100.0) / 100.0 : 0,
                "intentDistribution", intentDist.stream().map(row -> Map.of(
                        "intentType", row[0], "count", row[1])).toList(),
                "hotQuestions", hotQuestions.stream().map(row -> Map.of(
                        "question", row[0], "count", row[1])).toList()
        )));
    }

    @DeleteMapping("/qa-records/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteQaRecord(@PathVariable Long id, Authentication auth) {
        if (!qaRepo.existsById(id)) {
            return ResponseEntity.ok(ApiResponse.error(40401, "记录不存在"));
        }
        qaRepo.deleteById(id);
        saveAuditLog(auth != null ? auth.getName() : "system", "问答管理", "删除问答记录 #" + id);
        return ResponseEntity.ok(ApiResponse.success(null));
    }

    @DeleteMapping("/qa-records/batch")
    public ResponseEntity<ApiResponse<Map<String, Object>>> batchDeleteQaRecords(
            @RequestBody Map<String, Object> body, Authentication auth) {
        @SuppressWarnings("unchecked")
        List<Integer> rawIds = (List<Integer>) body.getOrDefault("ids", List.of());
        int deleted = 0;
        for (Integer rawId : rawIds) {
            Long id = rawId.longValue();
            if (qaRepo.existsById(id)) {
                qaRepo.deleteById(id);
                deleted++;
            }
        }
        saveAuditLog(auth != null ? auth.getName() : "system", "问答管理", "批量删除 " + deleted + " 条问答记录");
        return ResponseEntity.ok(ApiResponse.success(Map.of("deleted", deleted)));
    }

    @PostMapping("/qa-records/import")
    public ResponseEntity<ApiResponse<Map<String, Object>>> importQaRecords(
            @RequestBody Map<String, Object> body, Authentication auth) {
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> records = (List<Map<String, Object>>) body.getOrDefault("records", List.of());
        int imported = 0;
        for (Map<String, Object> item : records) {
            try {
                QaRecord r = new QaRecord();
                r.setUsername((String) item.getOrDefault("username", "unknown"));
                r.setQuestion((String) item.get("question"));
                r.setAnswer((String) item.get("answer"));
                r.setIntentType((String) item.getOrDefault("intentType", "AI"));
                if (item.get("confidenceScore") instanceof Number n)
                    r.setConfidenceScore(n.doubleValue());
                if (item.get("latencyMs") instanceof Number n)
                    r.setLatencyMs(n.intValue());
                if (item.get("subQuestions") instanceof String s && !s.isEmpty())
                    r.setSubQuestions(s);
                if (item.get("kgPath") instanceof String s && !s.isEmpty())
                    r.setKgPath(s);
                if (item.get("retrievalSources") instanceof String s && !s.isEmpty())
                    r.setRetrievalSources(s);
                // Custom timestamp support
                String ts = (String) item.get("createdAt");
                if (ts != null && !ts.isEmpty()) {
                    try {
                        r.setCreatedAt(LocalDateTime.parse(ts.replace(" ", "T")));
                    } catch (Exception e) {
                        r.setCreatedAt(LocalDateTime.now());
                    }
                } else {
                    r.setCreatedAt(LocalDateTime.now());
                }
                qaRepo.save(r);
                imported++;
            } catch (Exception e) {
                log.warn("Import record failed: {}", e.getMessage());
            }
        }
        saveAuditLog(auth != null ? auth.getName() : "system", "问答管理",
                "批量导入 " + imported + " 条问答记录");
        return ResponseEntity.ok(ApiResponse.success(Map.of("imported", imported)));
    }

    // -- helpers --

    @PostMapping("/documents/batch-update")
    public ResponseEntity<ApiResponse<Map<String, Object>>> batchUpdateDocuments(
            @RequestBody Map<String, Object> body, Authentication auth) {
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> updates = (List<Map<String, Object>>) body.getOrDefault("updates", List.of());
        int updated = 0;
        for (Map<String, Object> item : updates) {
            Long id = item.get("id") instanceof Number n ? n.longValue() : null;
            if (id == null) continue;
            KbDocument doc = docRepo.findById(id).orElse(null);
            if (doc == null) continue;
            if (item.get("fileSize") instanceof Number n) doc.setFileSize(n.longValue());
            if (item.get("chunkCount") instanceof Number n) doc.setChunkCount(n.intValue());
            if (item.get("createdAt") instanceof String s && !s.isEmpty()) {
                try {
                    doc.setCreatedAt(LocalDateTime.parse(s.replace(" ", "T")));
                } catch (Exception ignored) {}
            }
            if (item.get("categoryId") instanceof Number n) doc.setCategoryId(n.longValue());
            docRepo.save(doc);
            updated++;
        }
        saveAuditLog(auth != null ? auth.getName() : "system", "批量更新文档", "更新了 " + updated + " 条文档");
        return ResponseEntity.ok(ApiResponse.success(Map.of("updated", updated)));
    }

    private void saveAuditLog(String username, String action, String detail) {
        try {
            SysAuditLog l = new SysAuditLog();
            l.setUsername(username);
            l.setAction(action);
            l.setDetail(detail);
            auditRepo.save(l);
        } catch (Exception e) {
            log.error("Failed to save audit log: {}", e.getMessage());
        }
    }

    private LocalDateTime parseDate(String dateStr, boolean isStart) {
        if (dateStr == null || dateStr.isEmpty()) return null;
        try {
            LocalDate date = LocalDate.parse(dateStr);
            return isStart ? date.atStartOfDay() : date.atTime(LocalTime.MAX);
        } catch (Exception e) {
            return null;
        }
    }

    private String camelCase(String kebab) {
        if (kebab == null) return "";
        String[] parts = kebab.split("-");
        StringBuilder sb = new StringBuilder(parts[0]);
        for (int i = 1; i < parts.length; i++) {
            sb.append(Character.toUpperCase(parts[i].charAt(0)));
            if (parts[i].length() > 1) sb.append(parts[i].substring(1));
        }
        return sb.toString();
    }

    private String kebabCase(String camel) {
        if (camel == null) return "";
        return camel.replaceAll("([a-z])([A-Z])", "$1-$2").toLowerCase();
    }
}
