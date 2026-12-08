package com.agiliza.repo;

import com.agiliza.domain.InboxItem;
import org.springframework.data.jpa.repository.JpaRepository;

public interface InboxRepository extends JpaRepository<InboxItem, Long> {}
