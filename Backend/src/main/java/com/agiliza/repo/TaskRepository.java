package com.agiliza.repo;

import com.agiliza.domain.Task;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TaskRepository extends JpaRepository<Task, Long> {
  java.util.List<Task> findByUserIdOrderByIdAsc(Long userId);
  java.util.Optional<Task> findByIdAndUserId(Long id, Long userId);
}
