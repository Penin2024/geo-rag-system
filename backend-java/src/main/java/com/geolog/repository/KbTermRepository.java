package com.geolog.repository;

import com.geolog.entity.KbTerm;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface KbTermRepository extends JpaRepository<KbTerm, Long> {
    Page<KbTerm> findByCategory(String category, Pageable pageable);

    @Query("SELECT t FROM KbTerm t WHERE " +
           "LOWER(t.termCn) LIKE LOWER(CONCAT('%', :keyword, '%')) OR " +
           "LOWER(t.termEn) LIKE LOWER(CONCAT('%', :keyword, '%')) OR " +
           "LOWER(t.abbreviation) LIKE LOWER(CONCAT('%', :keyword, '%'))")
    Page<KbTerm> search(@Param("keyword") String keyword, Pageable pageable);

    @Query("SELECT t FROM KbTerm t WHERE t.category = :category AND (" +
           "LOWER(t.termCn) LIKE LOWER(CONCAT('%', :keyword, '%')) OR " +
           "LOWER(t.termEn) LIKE LOWER(CONCAT('%', :keyword, '%')) OR " +
           "LOWER(t.abbreviation) LIKE LOWER(CONCAT('%', :keyword, '%')))")
    Page<KbTerm> searchByCategory(@Param("keyword") String keyword, @Param("category") String category, Pageable pageable);
}
