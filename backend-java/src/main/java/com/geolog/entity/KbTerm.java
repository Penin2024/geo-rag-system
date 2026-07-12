package com.geolog.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "kb_term")
public class KbTerm {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(name = "term_cn", nullable = false, length = 200)
    private String termCn;
    @Column(name = "term_en", length = 200)
    private String termEn;
    @Column(length = 50)
    private String abbreviation;
    @Column(length = 50)
    private String category;
    @Column(columnDefinition = "TEXT")
    private String definition;
    @Column(columnDefinition = "TEXT")
    private String synonyms;
    @Column(name = "source_doc_id")
    private Long sourceDocId;
    @Column(name = "created_at")
    private LocalDateTime createdAt = LocalDateTime.now();

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getTermCn() { return termCn; }
    public void setTermCn(String termCn) { this.termCn = termCn; }
    public String getTermEn() { return termEn; }
    public void setTermEn(String termEn) { this.termEn = termEn; }
    public String getAbbreviation() { return abbreviation; }
    public void setAbbreviation(String abbreviation) { this.abbreviation = abbreviation; }
    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }
    public String getDefinition() { return definition; }
    public void setDefinition(String definition) { this.definition = definition; }
    public String getSynonyms() { return synonyms; }
    public void setSynonyms(String synonyms) { this.synonyms = synonyms; }
    public Long getSourceDocId() { return sourceDocId; }
    public void setSourceDocId(Long sourceDocId) { this.sourceDocId = sourceDocId; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}
