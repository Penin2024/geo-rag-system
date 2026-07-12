package com.geolog.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.geolog.dto.ApiResponse;
import com.geolog.entity.QaRecord;
import com.geolog.repository.QaRecordRepository;
import com.geolog.service.PythonAiClient;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.*;
import java.util.concurrent.Executors;

@RestController
@RequestMapping("/api/v1/qa")
public class QAController {

    private static final Logger log = LoggerFactory.getLogger(QAController.class);

    private final QaRecordRepository qaRepo;
    private final PythonAiClient aiClient;
    private final ObjectMapper objectMapper;

    @org.springframework.beans.factory.annotation.Value("${app.python-service-url}")
    private String pythonUrl;

    @org.springframework.beans.factory.annotation.Value("${app.python-service-key}")
    private String pythonKey;

    public QAController(QaRecordRepository qaRepo, PythonAiClient aiClient, ObjectMapper objectMapper) {
        this.qaRepo = qaRepo;
        this.aiClient = aiClient;
        this.objectMapper = objectMapper;
    }

    @PostMapping(value = "/ask", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter ask(@RequestBody Map<String, String> body, Authentication auth) {
        String question = body.get("question");
        String username = auth != null ? auth.getName() : "anonymous";
        SseEmitter emitter = new SseEmitter(120000L);
        long startTime = System.currentTimeMillis();

        Executors.newSingleThreadExecutor().execute(() -> {
            HttpURLConnection conn = null;
            StringBuilder fullAnswer = new StringBuilder();
            String intentType = "AI";
            Double confidence = null;
            StringBuilder subQuestionsJson = new StringBuilder();
            StringBuilder kgPathJson = new StringBuilder();
            StringBuilder sourcesJson = new StringBuilder();
            String currentEvent = "";

            try {
                URI uri = new URI(pythonUrl + "/ai/v1/chat");
                conn = (HttpURLConnection) uri.toURL().openConnection();
                conn.setRequestMethod("POST");
                conn.setRequestProperty("Content-Type", "application/json");
                conn.setRequestProperty("X-Internal-Key", pythonKey);
                conn.setDoOutput(true);
                conn.setConnectTimeout(10000);
                conn.setReadTimeout(110000);

                String reqBody = objectMapper.writeValueAsString(Map.of("question", question, "history", java.util.List.of()));
                conn.getOutputStream().write(reqBody.getBytes(StandardCharsets.UTF_8));
                conn.getOutputStream().flush();

                int responseCode = conn.getResponseCode();
                if (responseCode != 200) {
                    emitter.send(SseEmitter.event().name("error")
                            .data("{\"message\":\"Python AI service returned " + responseCode + "\"}"));
                    emitter.complete();
                    return;
                }

                BufferedReader reader = new BufferedReader(
                        new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8));
                String line;
                while ((line = reader.readLine()) != null) {
                    if (line.startsWith("event: ")) {
                        currentEvent = line.substring(7).trim();
                        emitter.send(SseEmitter.event().name(currentEvent));
                    } else if (line.startsWith("data: ")) {
                        String data = line.substring(6);
                        emitter.send(SseEmitter.event().data(data));

                        switch (currentEvent) {
                            case "token":
                                try {
                                    fullAnswer.append(objectMapper.readTree(data).get("text").asText());
                                } catch (Exception ignored) {}
                                break;
                            case "intent":
                                try {
                                    var node = objectMapper.readTree(data);
                                    if (node.has("intent")) intentType = node.get("intent").asText();
                                    if (node.has("confidence")) confidence = node.get("confidence").asDouble();
                                } catch (Exception ignored) {}
                                break;
                            case "sub_questions":
                                subQuestionsJson = new StringBuilder(data);
                                break;
                            case "kg_path":
                                kgPathJson = new StringBuilder(data);
                                break;
                            case "sources":
                                sourcesJson = new StringBuilder(data);
                                break;
                        }
                    }
                }
                reader.close();

                // 保存记录（在 complete 之前发送 saved 事件）
                int latencyMs = (int) (System.currentTimeMillis() - startTime);
                QaRecord r = new QaRecord();
                r.setQuestion(question);
                r.setAnswer(fullAnswer.toString());
                r.setUsername(username);
                r.setIntentType(intentType != null ? intentType : "AI");
                r.setConfidenceScore(confidence);
                r.setLatencyMs(latencyMs);
                r.setCreatedAt(LocalDateTime.now());
                if (subQuestionsJson.length() > 0) r.setSubQuestions(subQuestionsJson.toString());
                if (kgPathJson.length() > 0) r.setKgPath(kgPathJson.toString());
                if (sourcesJson.length() > 0) r.setRetrievalSources(sourcesJson.toString());
                qaRepo.save(r);

                emitter.send(SseEmitter.event().name("saved")
                        .data("{\"recordId\":" + r.getId() + "}"));
                emitter.complete();

            } catch (Exception e) {
                log.error("SSE proxy error: {}", e.getMessage());
                try {
                    emitter.send(SseEmitter.event().name("error")
                            .data("{\"message\":\"" + escapeJson(
                                "Python AI 服务连接失败，请检查服务是否已启动。错误: " + e.getMessage()) + "\"}"));
                    emitter.complete();
                } catch (Exception ex) {
                    emitter.completeWithError(ex);
                }
            } finally {
                if (conn != null) conn.disconnect();
            }
        });

        return emitter;
    }

    @PostMapping("/save")
    public ResponseEntity<ApiResponse<Map<String, Object>>> save(@RequestBody Map<String, Object> body, Authentication auth) {
        String question = (String) body.get("question");
        String answer = (String) body.get("answer");
        String intentType = (String) body.getOrDefault("intent", "AI");
        String username = auth != null ? auth.getName() : "anonymous";
        Double confidence = body.get("confidence") instanceof Number n ? n.doubleValue() : null;
        Integer latencyMs = body.get("latencyMs") instanceof Number n ? n.intValue() : null;

        QaRecord r = new QaRecord();
        r.setQuestion(question);
        r.setAnswer(answer);
        r.setUsername(username);
        r.setIntentType(intentType);
        r.setConfidenceScore(confidence);
        r.setLatencyMs(latencyMs);
        r.setCreatedAt(LocalDateTime.now());

        try {
            if (body.get("subQuestions") != null)
                r.setSubQuestions(objectMapper.writeValueAsString(body.get("subQuestions")));
            if (body.get("kgPath") != null)
                r.setKgPath(objectMapper.writeValueAsString(body.get("kgPath")));
            if (body.get("sources") != null)
                r.setRetrievalSources(objectMapper.writeValueAsString(body.get("sources")));
        } catch (Exception ignored) {}

        qaRepo.save(r);
        return ResponseEntity.ok(ApiResponse.success(Map.of("id", r.getId())));
    }

    @PutMapping("/feedback")
    public ResponseEntity<ApiResponse<Void>> feedback(@RequestBody Map<String, Object> body, Authentication auth) {
        try {
            Long recordId = body.get("recordId") != null ? Long.valueOf(body.get("recordId").toString()) : null;
            String rating = (String) body.getOrDefault("rating", "");
            boolean admin = isAdmin(auth);
            String currentUsername = auth != null ? auth.getName() : null;

            if (recordId != null) {
                qaRepo.findById(recordId).ifPresent(record -> {
                    if (admin || Objects.equals(record.getUsername(), currentUsername)) {
                        record.setFeedback(rating);
                        record.setUpdatedAt(LocalDateTime.now());
                        qaRepo.save(record);
                    }
                });
            }
        } catch (Exception e) {
            log.error("Feedback save error: {}", e.getMessage());
        }
        return ResponseEntity.ok(ApiResponse.success(null));
    }

    @GetMapping("/history")
    public ResponseEntity<ApiResponse<Map<String, Object>>> history(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String intentType,
            @RequestParam(required = false) String dateFrom,
            @RequestParam(required = false) String dateTo,
            Authentication auth) {

        boolean admin = isAdmin(auth);
        String currentUsername = auth != null ? auth.getName() : null;

        LocalDateTime from = parseDate(dateFrom, true);
        LocalDateTime to = parseDate(dateTo, false);

        var result = admin
                ? qaRepo.findAllWithFilters(keyword, null, intentType, from, to, PageRequest.of(page, size))
                : qaRepo.findByUserWithFilters(currentUsername, keyword, intentType, from, to, PageRequest.of(page, size));

        return ResponseEntity.ok(ApiResponse.success(Map.of(
                "list", result.getContent(), "total", result.getTotalElements(), "page", page)));
    }

    @GetMapping("/history/stats")
    public ResponseEntity<ApiResponse<Map<String, Object>>> historyStats(Authentication auth) {
        boolean admin = isAdmin(auth);
        String username = auth != null ? auth.getName() : null;

        long total = admin ? qaRepo.count() : qaRepo.countByUsername(username);
        LocalDateTime monthStart = LocalDateTime.now().withDayOfMonth(1).with(LocalTime.MIN);
        long monthCount = admin
                ? qaRepo.countByCreatedAtAfter(monthStart)
                : qaRepo.countByUsernameAndCreatedAtAfter(username, monthStart);
        Double avgConf = admin ? qaRepo.avgConfidence() : qaRepo.avgConfidenceByUsername(username);
        List<Object[]> intentDist = qaRepo.countByIntent();

        return ResponseEntity.ok(ApiResponse.success(Map.of(
                "total", total,
                "monthCount", monthCount,
                "avgConfidence", avgConf != null ? Math.round(avgConf * 100.0) / 100.0 : 0,
                "intentDistribution", intentDist.stream().map(row -> Map.of(
                        "intentType", row[0], "count", row[1])).toList()
        )));
    }

    @GetMapping("/history/{id}")
    public ResponseEntity<ApiResponse<QaRecord>> detail(@PathVariable Long id, Authentication auth) {
        var record = qaRepo.findById(id).orElse(null);
        if (record == null) {
            return ResponseEntity.ok(ApiResponse.error(40401, "记录不存在"));
        }
        if (!canAccess(record, auth)) {
            return ResponseEntity.ok(ApiResponse.error(40001, "无权查看此记录"));
        }
        return ResponseEntity.ok(ApiResponse.success(record));
    }

    @DeleteMapping("/history/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteRecord(@PathVariable Long id, Authentication auth) {
        var record = qaRepo.findById(id).orElse(null);
        if (record == null) {
            return ResponseEntity.ok(ApiResponse.error(40401, "记录不存在"));
        }
        if (!canAccess(record, auth)) {
            return ResponseEntity.ok(ApiResponse.error(40001, "无权删除此记录"));
        }
        qaRepo.deleteById(id);
        return ResponseEntity.ok(ApiResponse.success(null));
    }

    @DeleteMapping("/history/batch")
    public ResponseEntity<ApiResponse<Map<String, Object>>> batchDelete(
            @RequestBody Map<String, Object> body, Authentication auth) {
        @SuppressWarnings("unchecked")
        List<Integer> rawIds = (List<Integer>) body.getOrDefault("ids", List.of());
        boolean admin = isAdmin(auth);
        String currentUsername = auth != null ? auth.getName() : null;

        int deleted = 0;
        for (Integer rawId : rawIds) {
            Long id = rawId.longValue();
            var record = qaRepo.findById(id).orElse(null);
            if (record != null && (admin || Objects.equals(record.getUsername(), currentUsername))) {
                qaRepo.deleteById(id);
                deleted++;
            }
        }
        return ResponseEntity.ok(ApiResponse.success(Map.of("deleted", deleted)));
    }

    // -- helpers --

    private boolean isAdmin(Authentication auth) {
        return auth != null && auth.getAuthorities().stream()
                .anyMatch(g -> g.getAuthority().equals("ROLE_ADMIN"));
    }

    private boolean canAccess(QaRecord record, Authentication auth) {
        if (isAdmin(auth)) return true;
        String currentUsername = auth != null ? auth.getName() : null;
        return currentUsername != null && currentUsername.equals(record.getUsername());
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

    private String escapeJson(String s) {
        if (s == null) return "";
        return s.replace("\\", "\\\\").replace("\"", "\\\"")
                .replace("\n", "\\n").replace("\r", "\\r").replace("\t", "\\t");
    }
}
