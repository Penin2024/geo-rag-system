package com.geolog.repository;

import com.geolog.entity.SysAuditLog;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.List;

@Repository
public interface SysAuditLogRepository extends JpaRepository<SysAuditLog, Long> {
    List<SysAuditLog> findAllByOrderByCreatedAtDesc(Pageable pageable);
}
