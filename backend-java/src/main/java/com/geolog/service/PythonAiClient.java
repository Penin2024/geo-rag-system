package com.geolog.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;

import java.util.List;
import java.util.Map;

import java.util.List;
import java.util.Map;

@Service
public class PythonAiClient {

    private static final Logger log = LoggerFactory.getLogger(PythonAiClient.class);

    private final RestTemplate restTemplate;
    private final ObjectMapper objectMapper;
    private final String baseUrl;
    private final String internalKey;

    public PythonAiClient(
            @Value("${app.python-service-url}") String baseUrl,
            @Value("${app.python-service-key}") String internalKey,
            ObjectMapper objectMapper) {
        this.baseUrl = baseUrl;
        this.internalKey = internalKey;
        this.objectMapper = objectMapper;
        this.restTemplate = new RestTemplate();
    }

    private HttpHeaders headers() {
        HttpHeaders h = new HttpHeaders();
        h.set("X-Internal-Key", internalKey);
        h.setContentType(MediaType.APPLICATION_JSON);
        return h;
    }

    public Map<String, Object> chatSync(String question, List<Map<String, String>> history) {
        try {
            Map<String, Object> body = Map.of(
                "question", question,
                "history", history != null ? history : List.of()
            );
            HttpEntity<Map<String, Object>> entity = new HttpEntity<>(body, headers());
            ResponseEntity<String> resp = restTemplate.postForEntity(
                    baseUrl + "/ai/v1/chat/sync", entity, String.class);
            if (resp.getStatusCode().is2xxSuccessful() && resp.getBody() != null) {
                return objectMapper.readValue(resp.getBody(), new TypeReference<>() {});
            }
        } catch (Exception e) {
            log.error("Python AI chat sync failed: {}", e.getMessage());
        }
        return null;
    }

    public List<Map<String, Object>> search(String query, int topK) {
        try {
            String url = baseUrl + "/ai/v1/search?q=" +
                    java.net.URLEncoder.encode(query, "UTF-8") + "&top_k=" + topK;
            HttpEntity<Void> entity = new HttpEntity<>(headers());
            ResponseEntity<Map> resp = restTemplate.exchange(url, HttpMethod.GET, entity, Map.class);
            if (resp.getStatusCode().is2xxSuccessful() && resp.getBody() != null) {
                Object results = resp.getBody().get("results");
                if (results instanceof List) {
                    @SuppressWarnings("unchecked")
                    List<Map<String, Object>> list = (List<Map<String, Object>>) results;
                    return list;
                }
            }
        } catch (Exception e) {
            log.error("Python AI search failed: {}", e.getMessage());
        }
        return List.of();
    }

    /** Submit document for async processing (fire-and-forget). Throws on failure. */
    public void submitDocument(String documentId, String filePath, String fileType) {
        Map<String, Object> body = Map.of(
            "documentId", documentId, "filePath", filePath, "fileType", fileType
        );
        HttpEntity<Map<String, Object>> entity = new HttpEntity<>(body, headers());
        ResponseEntity<Map> resp = restTemplate.postForEntity(
                baseUrl + "/ai/v1/documents/process", entity, Map.class);
        if (!resp.getStatusCode().is2xxSuccessful()) {
            throw new RuntimeException("Python returned " + resp.getStatusCode());
        }
    }

    /** Get current processing stage (parse/chunk/embed/done/error). */
    public String getDocumentStatus(String documentId) {
        try {
            HttpEntity<Void> entity = new HttpEntity<>(headers());
            ResponseEntity<Map> resp = restTemplate.exchange(
                baseUrl + "/ai/v1/documents/process/" + documentId + "/status",
                HttpMethod.GET, entity, Map.class);
            if (resp.getBody() != null) {
                Map body = resp.getBody();
                Object stageObj = body.get("stage");
                if (stageObj instanceof String s && !s.isEmpty()) return s;
                Object statusObj = body.get("status");
                if (statusObj instanceof String s) return s;
            }
        } catch (Exception ignored) {}
        return "unknown";
    }

    /** Get final chunk count after processing completes. */
    public int getDocumentChunkCount(String documentId) {
        try {
            HttpEntity<Void> entity = new HttpEntity<>(headers());
            ResponseEntity<Map> resp = restTemplate.exchange(
                baseUrl + "/ai/v1/documents/process/" + documentId + "/status",
                HttpMethod.GET, entity, Map.class);
            if (resp.getBody() != null) {
                Object count = resp.getBody().get("chunkCount");
                if (count instanceof Number n) return n.intValue();
            }
        } catch (Exception ignored) {}
        return 0;
    }

    public Map<String, Object> processDocument(String documentId, String filePath, String fileType) {
        try {
            // 1. Submit async processing request
            Map<String, Object> body = Map.of(
                "documentId", documentId, "filePath", filePath, "fileType", fileType
            );
            HttpEntity<Map<String, Object>> entity = new HttpEntity<>(body, headers());
            ResponseEntity<Map> resp = restTemplate.postForEntity(
                    baseUrl + "/ai/v1/documents/process", entity, Map.class);
            if (!resp.getStatusCode().is2xxSuccessful()) {
                return Map.of("status", "error", "message", "Failed to submit processing request");
            }

            // 2. Poll for completion (max 5 minutes)
            for (int i = 0; i < 60; i++) {
                try { Thread.sleep(5000); } catch (InterruptedException e) { break; }
                try {
                    HttpEntity<Void> statusEntity = new HttpEntity<>(headers());
                    ResponseEntity<Map> statusResp = restTemplate.exchange(
                            baseUrl + "/ai/v1/documents/process/" + documentId + "/status",
                            HttpMethod.GET, statusEntity, Map.class);
                    if (statusResp.getStatusCode().is2xxSuccessful() && statusResp.getBody() != null) {
                        @SuppressWarnings("unchecked")
                        Map<String, Object> status = (Map<String, Object>) statusResp.getBody();
                        String s = (String) status.getOrDefault("status", "unknown");
                        if ("done".equals(s)) {
                            return Map.of("status", "success", "chunkCount", status.getOrDefault("chunkCount", 0));
                        }
                        if ("error".equals(s)) {
                            return Map.of("status", "error", "message", status.getOrDefault("message", "processing failed"));
                        }
                    }
                } catch (Exception ignored) {}
            }
            return Map.of("status", "error", "message", "Processing timed out");
        } catch (Exception e) {
            log.error("Python AI document process failed: {}", e.getMessage());
        }
        return Map.of("status", "error", "message", "Failed to call Python service");
    }

    public boolean deleteDocumentVectors(String documentId) {
        try {
            HttpEntity<Void> entity = new HttpEntity<>(headers());
            restTemplate.exchange(baseUrl + "/ai/v1/documents/" + documentId,
                    HttpMethod.DELETE, entity, Void.class);
            return true;
        } catch (Exception e) {
            log.error("Python AI document delete failed: {}", e.getMessage());
            return false;
        }
    }

    public boolean isHealthy() {
        try {
            ResponseEntity<Map> resp = restTemplate.getForEntity(
                    baseUrl + "/ai/v1/health", Map.class);
            return resp.getStatusCode().is2xxSuccessful();
        } catch (Exception e) {
            return false;
        }
    }
}
