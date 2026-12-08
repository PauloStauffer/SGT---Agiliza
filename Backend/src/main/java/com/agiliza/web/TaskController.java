package com.agiliza.web;

import com.agiliza.dto.TaskDtos;
import com.agiliza.service.TaskService;
import com.agiliza.service.UserService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.*;

/** /tarefas keeps demo-user compatibility; explicit user paths are local-only, not authorization. */
@RestController
@Profile("local")
@RequestMapping({"/tarefas", "/usuarios/{userId}/tarefas"})
public class TaskController {
  private final TaskService tasks;
  public TaskController(TaskService tasks) { this.tasks = tasks; }
  private Long owner(Long userId) { return userId == null ? UserService.DEMO_USER_ID : userId; }
  @GetMapping public List<TaskDtos.View> list(@PathVariable(required=false) Long userId) {
    return tasks.list(owner(userId));
  }
  @GetMapping("/{id}") public TaskDtos.View get(@PathVariable(required=false) Long userId, @PathVariable Long id) {
    return tasks.get(owner(userId), id);
  }
  @PostMapping @ResponseStatus(HttpStatus.CREATED)
  public TaskDtos.View create(@PathVariable(required=false) Long userId, @Valid @RequestBody TaskDtos.Create input) {
    return tasks.create(owner(userId), input);
  }
  @PatchMapping("/{id}") public TaskDtos.View update(@PathVariable(required=false) Long userId,
      @PathVariable Long id, @Valid @RequestBody TaskDtos.Patch patch) {
    return tasks.update(owner(userId), id, patch);
  }
  @DeleteMapping("/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
  public void remove(@PathVariable(required=false) Long userId, @PathVariable Long id) {
    tasks.remove(owner(userId), id);
  }
}
