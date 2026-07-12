package com.geolog.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "qa_record")
public class QaRecord {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(name = "user_id")
    private Long userId;
    @Column(length = 50)
    private String username;
    @Column(columnDefinition = "TEXT", nullable = false)
    private String question;
    @Column(columnDefinition = "TEXT")
    private String answer;
    @Column(name = "intent_type", length = 50)
    private String intentType;
    @Column(name = "confidence_score")
    private Double confidenceScore;
    @Column(name = "sub_questions", columnDefinition = "TEXT")
    private String subQuestions;
    @Column(name = "kg_path", columnDefinition = "TEXT")
    private String kgPath;
    @Column(name = "retrieval_sources", columnDefinition = "TEXT")
    private String retrievalSources;
    @Column(name = "latency_ms")
    private Integer latencyMs;
    @Column(length = 20)
    private String feedback;
    @Column(name = "created_at")
    private LocalDateTime createdAt = LocalDateTime.now();
    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }
    public String getUsername() { return username; }
    public void setUsername(String username) { this.username = username; }
    public String getQuestion() { return question; }
    public void setQuestion(String question) { this.question = question; }
    public String getAnswer() { return answer; }
    public void setAnswer(String answer) { this.answer = answer; }
    public String getIntentType() { return intentType; }
    public void setIntentType(String intentType) { this.intentType = intentType; }
    public Double getConfidenceScore() { return confidenceScore; }
    public void setConfidenceScore(Double confidenceScore) { this.confidenceScore = confidenceScore; }
    public String getSubQuestions() { return subQuestions; }
    public void setSubQuestions(String subQuestions) { this.subQuestions = subQuestions; }
    public String getKgPath() { return kgPath; }
    public void setKgPath(String kgPath) { this.kgPath = kgPath; }
    public String getRetrievalSources() { return retrievalSources; }
    public void setRetrievalSources(String retrievalSources) { this.retrievalSources = retrievalSources; }
    public Integer getLatencyMs() { return latencyMs; }
    public void setLatencyMs(Integer latencyMs) { this.latencyMs = latencyMs; }
    public String getFeedback() { return feedback; }
    public void setFeedback(String feedback) { this.feedback = feedback; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
}
