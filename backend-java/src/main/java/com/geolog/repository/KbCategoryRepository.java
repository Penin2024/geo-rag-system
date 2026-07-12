package com.geolog.repository;

import com.geolog.entity.KbCategory;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface KbCategoryRepository extends JpaRepository<KbCategory, Long> {
    List<KbCategory> findByParentIdOrderBySortOrder(Long parentId);
    List<KbCategory> findByParentIdIsNullOrderBySortOrder();
}
