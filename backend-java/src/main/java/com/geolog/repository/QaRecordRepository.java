package com.geolog.repository;

import com.geolog.entity.QaRecord;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import java.time.LocalDateTime;
import java.util.List;

@Repository
public interface QaRecordRepository extends JpaRepository<QaRecord, Long> {
    Page<QaRecord> findByUserId(Long userId, Pageable pageable);
    Page<QaRecord> findByUserIdOrderByCreatedAtDesc(Long userId, Pageable pageable);
    Page<QaRecord> findByUsernameContainingIgnoreCase(String username, Pageable pageable);
    Page<QaRecord> findByIntentType(String intentType, Pageable pageable);

    @Query("SELECT q FROM QaRecord q WHERE q.createdAt BETWEEN :start AND :end")
    Page<QaRecord> findByDateRange(@Param("start") LocalDateTime start, @Param("end") LocalDateTime end, Pageable pageable);

    long countByCreatedAtBetween(LocalDateTime start, LocalDateTime end);

    @Query("SELECT q.question, COUNT(q) as cnt FROM QaRecord q GROUP BY q.question ORDER BY cnt DESC")
    List<Object[]> findHotQuestions(Pageable pageable);

    @Query("SELECT q.intentType, COUNT(q) as cnt FROM QaRecord q GROUP BY q.intentType")
    List<Object[]> countByIntent();

    Page<QaRecord> findAllByOrderByCreatedAtDesc(Pageable pageable);

    long countByCreatedAtAfter(LocalDateTime since);

    @Query("SELECT COUNT(DISTINCT q.username) FROM QaRecord q WHERE q.createdAt > :since")
    long countDistinctUsersSince(@Param("since") LocalDateTime since);

    @Query("SELECT AVG(q.confidenceScore) FROM QaRecord q WHERE q.confidenceScore IS NOT NULL")
    Double avgConfidence();

    @Query("SELECT AVG(q.confidenceScore) FROM QaRecord q WHERE q.createdAt > :since AND q.confidenceScore IS NOT NULL")
    Double avgConfidenceSince(@Param("since") LocalDateTime since);

    // -- 用户侧增强查询：按用户名精确匹配 + 多条件组合 --
    @Query("SELECT q FROM QaRecord q WHERE q.username = :username " +
           "AND (:keyword IS NULL OR q.question LIKE %:keyword% OR q.answer LIKE %:keyword%) " +
           "AND (:intentType IS NULL OR q.intentType = :intentType) " +
           "AND (CAST(:dateFrom AS java.time.LocalDateTime) IS NULL OR q.createdAt >= :dateFrom) " +
           "AND (CAST(:dateTo AS java.time.LocalDateTime) IS NULL OR q.createdAt <= :dateTo) " +
           "ORDER BY q.createdAt DESC")
    Page<QaRecord> findByUserWithFilters(@Param("username") String username,
                                         @Param("keyword") String keyword,
                                         @Param("intentType") String intentType,
                                         @Param("dateFrom") LocalDateTime dateFrom,
                                         @Param("dateTo") LocalDateTime dateTo,
                                         Pageable pageable);

    // -- 管理侧增强查询：全量多条件组合 --
    @Query("SELECT q FROM QaRecord q WHERE " +
           "(:keyword IS NULL OR q.question LIKE %:keyword% OR q.answer LIKE %:keyword%) " +
           "AND (:username IS NULL OR q.username LIKE %:username%) " +
           "AND (:intentType IS NULL OR q.intentType = :intentType) " +
           "AND (CAST(:dateFrom AS java.time.LocalDateTime) IS NULL OR q.createdAt >= :dateFrom) " +
           "AND (CAST(:dateTo AS java.time.LocalDateTime) IS NULL OR q.createdAt <= :dateTo) " +
           "ORDER BY q.createdAt DESC")
    Page<QaRecord> findAllWithFilters(@Param("keyword") String keyword,
                                      @Param("username") String username,
                                      @Param("intentType") String intentType,
                                      @Param("dateFrom") LocalDateTime dateFrom,
                                      @Param("dateTo") LocalDateTime dateTo,
                                      Pageable pageable);

    // -- 用户侧统计 --
    long countByUsername(String username);

    long countByUsernameAndCreatedAtAfter(String username, LocalDateTime since);

    @Query("SELECT AVG(q.confidenceScore) FROM QaRecord q WHERE q.username = :username AND q.confidenceScore IS NOT NULL")
    Double avgConfidenceByUsername(@Param("username") String username);
}
