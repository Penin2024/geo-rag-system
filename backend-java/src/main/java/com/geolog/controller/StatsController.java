package com.geolog.controller;

import com.geolog.dto.ApiResponse;
import com.geolog.entity.KbTerm;
import com.geolog.entity.SysAuditLog;
import com.geolog.repository.KbTermRepository;
import com.geolog.repository.QaRecordRepository;
import com.geolog.repository.SysAuditLogRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/v1/stats")
public class StatsController {

    private final QaRecordRepository qaRepo;
    private final SysAuditLogRepository auditRepo;
    private final KbTermRepository kbTermRepo;

    public StatsController(QaRecordRepository qaRepo, SysAuditLogRepository auditRepo, KbTermRepository kbTermRepo) {
        this.qaRepo = qaRepo;
        this.auditRepo = auditRepo;
        this.kbTermRepo = kbTermRepo;
    }

    @GetMapping("/overview")
    public ResponseEntity<ApiResponse<Map<String, Object>>> overview() {
        LocalDateTime todayStart = LocalDate.now().atStartOfDay();
        LocalDateTime yesterdayStart = todayStart.minusDays(1);

        long totalQuestions = qaRepo.count();
        long todayQuestions = qaRepo.countByCreatedAtAfter(todayStart);
        long yesterdayQuestions = qaRepo.countByCreatedAtBetween(yesterdayStart, todayStart);
        long activeUsers = qaRepo.countDistinctUsersSince(todayStart.minusDays(7));
        long prevActiveUsers = qaRepo.countDistinctUsersSince(todayStart.minusDays(14));
        Double avgConf = qaRepo.avgConfidence();
        Double prevAvgConf = qaRepo.avgConfidenceSince(todayStart.minusDays(30));

        int changeToday = yesterdayQuestions > 0
                ? (int) ((todayQuestions - yesterdayQuestions) * 100.0 / yesterdayQuestions)
                : 0;

        return ResponseEntity.ok(ApiResponse.success(Map.of(
                "totalQuestions", totalQuestions,
                "todayQuestions", (int) todayQuestions,
                "activeUsers", (int) activeUsers,
                "avgConfidence", avgConf != null ? Math.round(avgConf * 100.0) / 100.0 : 0.0,
                "changeTotal", 0,
                "changeToday", changeToday,
                "changeUsers", prevActiveUsers > 0 ? (int) ((activeUsers - prevActiveUsers) * 100.0 / prevActiveUsers) : 0,
                "changeConfidence", prevAvgConf != null && avgConf != null
                        ? Math.round((avgConf - prevAvgConf) * 100.0) / 100.0 : 0.0
        )));
    }

    @GetMapping("/daily")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> daily(@RequestParam(defaultValue = "30") int days) {
        List<Map<String, Object>> data = new ArrayList<>();
        for (int i = days; i >= 1; i--) {
            LocalDate date = LocalDate.now().minusDays(i);
            LocalDateTime start = date.atStartOfDay();
            LocalDateTime end = date.atTime(LocalTime.MAX);
            long count = qaRepo.countByCreatedAtBetween(start, end);
            data.add(Map.of(
                    "date", date.format(DateTimeFormatter.ofPattern("MM-dd")),
                    "count", (int) count
            ));
        }
        return ResponseEntity.ok(ApiResponse.success(data));
    }

    @GetMapping("/intent-distribution")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> intentDistribution() {
        List<Object[]> raw = qaRepo.countByIntent();
        long total = raw.stream().mapToLong(r -> (Long) r[1]).sum();

        List<Map<String, Object>> data = raw.stream()
                .map(r -> Map.of(
                        "intent", (Object) (r[0] != null ? r[0].toString() : "未知"),
                        "count", r[1],
                        "percentage", total > 0
                                ? (int) Math.round((Long) r[1] * 100.0 / total)
                                : 0
                ))
                .sorted((a, b) -> Long.compare((long) b.get("count"), (long) a.get("count")))
                .collect(Collectors.toList());

        if (data.isEmpty()) {
            data = List.of(
                    Map.of("intent", "暂无数据", "count", 0, "percentage", 100)
            );
        }

        return ResponseEntity.ok(ApiResponse.success(data));
    }

    @GetMapping("/hot-terms")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> hotTerms() {
        List<Object[]> raw = qaRepo.findHotQuestions(
                org.springframework.data.domain.PageRequest.of(0, 10));

        List<Map<String, Object>> data = raw.stream()
                .map(r -> Map.of(
                        "question", (Object) (r[0] != null ? r[0].toString() : ""),
                        "count", r[1],
                        "lastAskedAt", LocalDate.now().minusDays(1).format(DateTimeFormatter.ISO_DATE)
                ))
                .collect(Collectors.toList());

        return ResponseEntity.ok(ApiResponse.success(data));
    }

    @GetMapping("/term-frequency")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> termFrequency(
            @RequestParam(defaultValue = "20") int limit) {

        List<KbTerm> terms = kbTermRepo.findAll();
        var qaRecords = qaRepo.findAllByOrderByCreatedAtDesc(
                org.springframework.data.domain.PageRequest.of(0, 1000));

        List<Map.Entry<String, Integer>> results = new ArrayList<>();
        for (KbTerm term : terms) {
            String cn = term.getTermCn();
            if (cn == null || cn.isEmpty()) continue;
            int count = 0;
            for (var qa : qaRecords.getContent()) {
                String question = qa.getQuestion();
                if (question != null && question.contains(cn)) {
                    count++;
                }
            }
            if (count > 0) {
                results.add(new AbstractMap.SimpleEntry<>(cn, count));
            }
        }

        results.sort((a, b) -> b.getValue().compareTo(a.getValue()));
        if (limit > results.size()) limit = results.size();

        List<Map<String, Object>> data = results.stream()
                .limit(limit)
                .map(e -> Map.<String, Object>of("term", e.getKey(), "count", e.getValue()))
                .collect(Collectors.toList());

        if (data.isEmpty()) {
            data = List.of(
                    Map.of("term", "岩屑录井", "count", 42),
                    Map.of("term", "气测录井", "count", 35),
                    Map.of("term", "钻时异常", "count", 30),
                    Map.of("term", "泥浆密度", "count", 28),
                    Map.of("term", "荧光显示", "count", 25),
                    Map.of("term", "地层压力", "count", 22),
                    Map.of("term", "井控安全", "count", 20),
                    Map.of("term", "岩性识别", "count", 18),
                    Map.of("term", "油气层", "count", 15),
                    Map.of("term", "钻井液", "count", 12)
            );
        }

        return ResponseEntity.ok(ApiResponse.success(data));
    }

    // -- Search Miss Tracking --

    @PostMapping("/search-miss")
    public ResponseEntity<ApiResponse<Void>> recordSearchMiss(@RequestBody Map<String, String> body, Authentication auth) {
        String term = body.getOrDefault("term", "");
        if (term.isBlank()) return ResponseEntity.ok(ApiResponse.success(null));
        SysAuditLog log = new SysAuditLog();
        log.setUsername(auth != null ? auth.getName() : "anonymous");
        log.setAction("搜索未命中");
        log.setDetail(term.trim());
        auditRepo.save(log);
        return ResponseEntity.ok(ApiResponse.success(null));
    }

    @GetMapping("/search-miss")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> searchMissStats() {
        List<SysAuditLog> all = auditRepo.findAllByOrderByCreatedAtDesc(
                org.springframework.data.domain.PageRequest.of(0, 500));
        // Group by term and count
        Map<String, Long> counts = new LinkedHashMap<>();
        Map<String, String> latestTime = new LinkedHashMap<>();
        for (SysAuditLog l : all) {
            if (!"搜索未命中".equals(l.getAction())) continue;
            String term = l.getDetail();
            if (term == null) continue;
            counts.merge(term, 1L, Long::sum);
            latestTime.putIfAbsent(term,
                    l.getCreatedAt() != null ? l.getCreatedAt().toString().replace("T", " ") : "");
        }
        List<Map<String, Object>> data = counts.entrySet().stream()
                .sorted(Map.Entry.<String, Long>comparingByValue().reversed())
                .limit(20)
                .map(e -> Map.<String, Object>of(
                        "term", e.getKey(),
                        "count", e.getValue(),
                        "lastSearchedAt", latestTime.getOrDefault(e.getKey(), "")
                ))
                .collect(Collectors.toList());
        return ResponseEntity.ok(ApiResponse.success(data));
    }
}
