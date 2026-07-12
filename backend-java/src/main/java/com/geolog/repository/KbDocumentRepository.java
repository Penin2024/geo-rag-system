package com.geolog.repository;

import com.geolog.entity.KbDocument;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.List;

@Repository
public interface KbDocumentRepository extends JpaRepository<KbDocument, Long> {
    List<KbDocument> findByCategoryId(Long categoryId);
    List<KbDocument> findByStatus(String status);
    List<KbDocument> findByTitleContainingIgnoreCase(String title);
}
