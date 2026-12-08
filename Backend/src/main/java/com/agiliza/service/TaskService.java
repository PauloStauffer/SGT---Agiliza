package com.agiliza.service;

import com.agiliza.domain.Task;
import com.agiliza.dto.TaskDtos;
import com.agiliza.repo.TaskRepository;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("local")
@Transactional
public class TaskService {
  private final TaskRepository repo;
  private final UserService users;
  public TaskService(TaskRepository repo, UserService users) { this.repo = repo; this.users = users; }
  private Task require(Long owner, Long id) {
    return repo.findByIdAndUserId(id, owner).orElseThrow();
  }
  private String time(String value) {
    if (!value.isEmpty()) LocalTime.parse(value);
    return value;
  }
  @Transactional(readOnly=true)
  public List<TaskDtos.View> list(Long owner) {
    users.require(owner);
    return repo.findByUserIdOrderByIdAsc(owner).stream().map(TaskDtos.View::of).toList();
  }
  @Transactional(readOnly=true)
  public TaskDtos.View get(Long owner, Long id) { return TaskDtos.View.of(require(owner, id)); }
  public TaskDtos.View create(Long owner, TaskDtos.Create input) {
    Task t = new Task();
    t.user = users.require(owner);
    t.title = input.title().strip(); t.area = input.area().strip();
    t.duration = input.duration(); t.priority = input.priority();
    t.complexity = input.complexity(); t.status = input.status();
    t.date = LocalDate.parse(input.date()); t.startTime = time(input.startTime());
    return TaskDtos.View.of(repo.saveAndFlush(t));
  }
  public TaskDtos.View update(Long owner, Long id, TaskDtos.Patch p) {
    Task t = require(owner, id);
    if (p.title() != null) t.title = p.title().strip();
    if (p.area() != null) t.area = p.area().strip();
    if (p.duration() != null) t.duration = p.duration();
    if (p.priority() != null) t.priority = p.priority();
    if (p.complexity() != null) t.complexity = p.complexity();
    if (p.status() != null) t.status = p.status();
    if (p.date() != null) t.date = LocalDate.parse(p.date());
    if (p.startTime() != null) t.startTime = time(p.startTime());
    return TaskDtos.View.of(repo.saveAndFlush(t));
  }
  public void remove(Long owner, Long id) { repo.delete(require(owner, id)); }
}
