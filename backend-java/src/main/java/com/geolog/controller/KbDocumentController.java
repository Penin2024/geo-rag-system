package com.geolog.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.geolog.dto.ApiResponse;
import com.geolog.entity.KbDocument;
import com.geolog.entity.SysAuditLog;
import com.geolog.repository.KbCategoryRepository;
import com.geolog.repository.KbDocumentRepository;
import com.geolog.repository.SysAuditLogRepository;
import com.geolog.service.PythonAiClient;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/v1/kb")
public class KbDocumentController {

    private static final Logger log = LoggerFactory.getLogger(KbDocumentController.class);

    private final KbDocumentRepository docRepo;
    private final KbCategoryRepository catRepo;
    private final SysAuditLogRepository auditRepo;
    private final PythonAiClient aiClient;
    private final ObjectMapper objectMapper;

    @Value("${app.upload-dir:./uploads}")
    private String uploadDir;

    public KbDocumentController(KbDocumentRepository docRepo, KbCategoryRepository catRepo,
                                SysAuditLogRepository auditRepo, PythonAiClient aiClient,
                                ObjectMapper objectMapper) {
        this.docRepo = docRepo;
        this.catRepo = catRepo;
        this.auditRepo = auditRepo;
        this.aiClient = aiClient;
        this.objectMapper = objectMapper;
    }

    @GetMapping("/documents")
    public ResponseEntity<ApiResponse<Map<String, Object>>> list(
            @RequestParam(required = false) Long category,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String keyword,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int size) {

        List<KbDocument> all = docRepo.findAll();

        if (category != null) {
            all = all.stream().filter(d -> category.equals(d.getCategoryId())).collect(Collectors.toList());
        }
        if (status != null && !status.isEmpty() && !"all".equals(status)) {
            all = all.stream().filter(d -> status.equals(d.getStatus())).collect(Collectors.toList());
        }
        if (keyword != null && !keyword.isEmpty()) {
            String kw = keyword.toLowerCase();
            all = all.stream().filter(d ->
                d.getTitle().toLowerCase().contains(kw) ||
                (d.getFilePath() != null && d.getFilePath().toLowerCase().contains(kw))
            ).collect(Collectors.toList());
        }

        all.sort((a, b) -> b.getCreatedAt().compareTo(a.getCreatedAt()));

        int total = all.size();
        int from = (page - 1) * size;
        int to = Math.min(from + size, total);
        List<KbDocument> paged = all.subList(Math.min(from, total), to);

        return ResponseEntity.ok(ApiResponse.success(Map.of(
                "list", paged, "total", total, "page", page)));
    }

    @PostMapping("/documents/upload")
    public ResponseEntity<ApiResponse<Map<String, Object>>> upload(
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "title", required = false) String title,
            @RequestParam(value = "categoryId", required = false) Long categoryId,
            Authentication auth) {

        try {
            String username = auth != null ? auth.getName() : "system";
            String originalName = file.getOriginalFilename();
            String docTitle = (title != null && !title.isEmpty()) ? title : originalName;
            String fileType = getExtension(originalName);

            // Create upload directory if not exists
            Path uploadPath = Paths.get(uploadDir);
            Files.createDirectories(uploadPath);

            // Save file to disk
            String storedName = System.currentTimeMillis() + "_" + originalName;
            Path filePath = uploadPath.resolve(storedName);
            file.transferTo(filePath.toFile());

            // Create DB record
            KbDocument doc = new KbDocument();
            doc.setTitle(docTitle);
            doc.setCategoryId(categoryId);
            doc.setFilePath(filePath.toAbsolutePath().toString());
            doc.setFileType(fileType);
            doc.setFileSize(file.getSize());
            doc.setStatus("PROCESSING");
            doc.setProgress("parse");
            doc.setUploadBy(1L);
            docRepo.save(doc);

            // Async: submit to Python then poll progress
            final Long docId = doc.getId();
            final String fPath = filePath.toAbsolutePath().toString();
            CompletableFuture.runAsync(() -> {
                try {
                    // 1. Submit to Python
                    aiClient.submitDocument(String.valueOf(docId), fPath, fileType);

                    // 2. Poll for progress, update DB at each stage
                    String lastStage = "parse";
                    for (int i = 0; i < 120; i++) { // max 4 minutes
                        try { Thread.sleep(2000); } catch (InterruptedException e) { break; }
                        String stage = aiClient.getDocumentStatus(String.valueOf(docId));
                        if (stage != null && !stage.equals(lastStage)) {
                            lastStage = stage;
                            final String s = stage;
                            docRepo.findById(docId).ifPresent(d -> {
                                d.setProgress(s);
                                docRepo.save(d);
                            });
                            if ("done".equals(stage)) {
                                // Get final chunk count
                                int chunks = aiClient.getDocumentChunkCount(String.valueOf(docId));
                                docRepo.findById(docId).ifPresent(d -> {
                                    d.setStatus("DONE");
                                    d.setProgress("done");
                                    if (chunks > 0) d.setChunkCount(chunks);
                                    docRepo.save(d);
                                });
                                return;
                            }
                            if ("error".equals(stage)) {
                                docRepo.findById(docId).ifPresent(d -> {
                                    d.setStatus("FAILED");
                                    d.setProgress("error");
                                    docRepo.save(d);
                                });
                                return;
                            }
                        }
                    }
                    // Timeout
                    docRepo.findById(docId).ifPresent(d -> {
                        d.setStatus("FAILED");
                        d.setProgress("error");
                        docRepo.save(d);
                    });
                } catch (Exception e) {
                    log.error("Async document processing failed: {}", e.getMessage());
                    docRepo.findById(docId).ifPresent(d -> {
                        d.setStatus("FAILED");
                        d.setProgress("error");
                        docRepo.save(d);
                    });
                }
            });

            // Audit log
            saveAudit(username, "文档上传", docTitle);

            return ResponseEntity.ok(ApiResponse.success(Map.of(
                    "id", String.valueOf(docId), "status", "PROCESSING")));
        } catch (Exception e) {
            log.error("Upload failed: {}", e.getMessage());
            return ResponseEntity.ok(ApiResponse.error(50001, "上传失败: " + e.getMessage()));
        }
    }

    @GetMapping("/documents/{id}/status")
    public ResponseEntity<ApiResponse<Map<String, Object>>> documentStatus(@PathVariable String id) {
        String stage = aiClient.getDocumentStatus(id);
        int chunks = "done".equals(stage) ? aiClient.getDocumentChunkCount(id) : 0;
        return ResponseEntity.ok(ApiResponse.success(Map.of(
                "stage", stage, "chunkCount", chunks)));
    }

    @DeleteMapping("/documents/{id}")
    public ResponseEntity<ApiResponse<Void>> delete(@PathVariable Long id, Authentication auth) {
        KbDocument doc = docRepo.findById(id).orElse(null);
        if (doc != null) {
            // Delete physical file
            try {
                if (doc.getFilePath() != null) {
                    File f = new File(doc.getFilePath());
                    if (f.exists()) f.delete();
                }
            } catch (Exception ignored) {}
            // Delete vectors from Python
            aiClient.deleteDocumentVectors(String.valueOf(id));
            docRepo.deleteById(id);
            saveAudit(auth != null ? auth.getName() : "system", "文档删除", doc.getTitle());
        }
        return ResponseEntity.ok(ApiResponse.success(null));
    }

    @PutMapping("/documents/{id}/reprocess")
    public ResponseEntity<ApiResponse<Map<String, String>>> reprocess(@PathVariable Long id, Authentication auth) {
        KbDocument doc = docRepo.findById(id).orElse(null);
        if (doc == null) {
            return ResponseEntity.ok(ApiResponse.error(40401, "文档不存在"));
        }
        doc.setStatus("PROCESSING");
        doc.setProgress("parse");
        docRepo.save(doc);

        final Long docId = doc.getId();
        final String filePath = doc.getFilePath();
        final String fileType = doc.getFileType();
        CompletableFuture.runAsync(() -> {
            try {
                Map<String, Object> result = aiClient.processDocument(
                        String.valueOf(docId), filePath, fileType);
                String status = "error".equals(result.get("status")) ? "FAILED" : "DONE";
                Integer chunkCount = result.get("chunkCount") instanceof Integer
                        ? (Integer) result.get("chunkCount") : null;
                docRepo.findById(docId).ifPresent(d -> {
                    d.setStatus(status);
                    d.setProgress(status.equals("DONE") ? "done" : "error");
                    if (chunkCount != null) d.setChunkCount(chunkCount);
                    docRepo.save(d);
                });
            } catch (Exception e) {
                log.error("Reprocess failed: {}", e.getMessage());
                docRepo.findById(docId).ifPresent(d -> {
                    d.setStatus("FAILED");
                    d.setProgress("error");
                    docRepo.save(d);
                });
            }
        });

        saveAudit(auth != null ? auth.getName() : "system", "文档重处理", doc.getTitle());
        return ResponseEntity.ok(ApiResponse.success(Map.of("status", "PROCESSING")));
    }

    private String getExtension(String filename) {
        if (filename == null || !filename.contains(".")) return "unknown";
        return filename.substring(filename.lastIndexOf(".") + 1).toLowerCase();
    }

    private java.io.File findFile(java.io.File dir, String name) {
        if (!dir.exists()) return new java.io.File("");
        java.io.File[] files = dir.listFiles();
        if (files == null) return new java.io.File("");
        for (java.io.File f : files) {
            if (f.isDirectory()) {
                java.io.File found = findFile(f, name);
                if (found.exists()) return found;
            } else if (f.getName().equals(name)) {
                return f;
            }
        }
        return new java.io.File("");
    }

    @GetMapping("/documents/sync-get")
    public ResponseEntity<ApiResponse<Map<String, Object>>> syncDocumentGet(
            @RequestParam String title,
            @RequestParam String category,
            @RequestParam(defaultValue = "unknown") String fileType,
            @RequestParam(defaultValue = "0") int chunkCount) {
        Map<String, Object> body = Map.of("title", title, "category", category, "fileType", fileType, "chunkCount", chunkCount);
        return syncDocument(body);
    }

    @PostMapping("/documents/sync")
    public ResponseEntity<ApiResponse<Map<String, Object>>> syncDocument(@RequestBody Map<String, Object> body) {
        String title = (String) body.get("title");
        String categoryName = (String) body.get("category");
        String fileType = (String) body.getOrDefault("fileType", "unknown");
        int chunkCount = body.get("chunkCount") instanceof Number n ? n.intValue() : 0;

        // Find or match category by name
        Long categoryId = null;
        if (categoryName != null) {
            var cats = catRepo.findAll();
            for (var c : cats) {
                if (c.getName().equals(categoryName)) {
                    categoryId = c.getId();
                    break;
                }
            }
        }

        // Try to find actual file size from uploads or source materials
        long fileSize = 0L;
        try {
            java.io.File f = new java.io.File(uploadDir, title);
            if (!f.exists()) {
                // Try matching by suffix (uploaded files have timestamp prefix)
                java.io.File[] matches = new java.io.File(uploadDir).listFiles(
                    (dir, name) -> name.endsWith("_" + title));
                if (matches != null && matches.length > 0) f = matches[0];
            }
            // Also search 毕设材料 (sibling directory)
            if (!f.exists()) {
                java.io.File sourceDir = new java.io.File(uploadDir).getParentFile();
                if (sourceDir != null) {
                    f = findFile(new java.io.File(sourceDir, "毕设材料"), title);
                }
            }
            if (f.exists()) fileSize = f.length();
        } catch (Exception ignored) {}

        KbDocument doc = new KbDocument();
        doc.setTitle(title);
        doc.setCategoryId(categoryId);
        doc.setFileType(fileType);
        doc.setFileSize(fileSize);
        doc.setChunkCount(chunkCount);
        doc.setStatus("DONE");
        doc.setUploadBy(1L);
        docRepo.save(doc);

        return ResponseEntity.ok(ApiResponse.success(Map.of("id", doc.getId(), "status", "DONE")));
    }

    private void saveAudit(String username, String action, String detail) {
        try {
            SysAuditLog l = new SysAuditLog();
            l.setUsername(username);
            l.setAction(action);
            l.setDetail(detail != null && detail.length() > 200 ? detail.substring(0, 200) : detail);
            auditRepo.save(l);
        } catch (Exception ignored) {}
    }
}
