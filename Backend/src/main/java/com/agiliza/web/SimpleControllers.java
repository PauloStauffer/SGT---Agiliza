package com.agiliza.web;

import com.agiliza.domain.*;
import com.agiliza.repo.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.List;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

class SimpleControllers {
  public record NameInput(@NotBlank @Size(max = 80) String name) {}
  public record TitleInput(@NotBlank @Size(max = 200) String title) {}
  public record GoalInput(@NotBlank String title, @NotNull String area, @NotNull String target) {}
  public record GoalPatch(@Size(min = 1) String title, String area, String target) {}

  @RestController @Profile("local") @RequestMapping("/areas")
  static class AreaController {
    private final AreaRepository repo;
    AreaController(AreaRepository repo) { this.repo = repo; }
    @GetMapping List<Area> list() { return repo.findAll(); }
    @PostMapping @ResponseStatus(HttpStatus.CREATED)
    Area create(@Valid @RequestBody NameInput in) { Area a = new Area(); a.name = in.name().trim(); return repo.save(a); }
  }

  @RestController @Profile("local") @RequestMapping("/entrada")
  static class InboxController {
    private final InboxRepository repo;
    InboxController(InboxRepository repo) { this.repo = repo; }
    @GetMapping List<InboxItem> list() { return repo.findAll(); }
    @PostMapping @ResponseStatus(HttpStatus.CREATED)
    InboxItem create(@Valid @RequestBody TitleInput in) { InboxItem i = new InboxItem(); i.title = in.title().trim(); return repo.save(i); }
    @DeleteMapping("/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    void remove(@PathVariable Long id) { repo.delete(repo.findById(id).orElseThrow()); }
  }

  @RestController @Profile("local") @RequestMapping("/metas")
  static class GoalController {
    private final GoalRepository repo;
    GoalController(GoalRepository repo) { this.repo = repo; }
    @GetMapping List<Goal> list() { return repo.findAll(); }
    @PostMapping @ResponseStatus(HttpStatus.CREATED)
    Goal create(@Valid @RequestBody GoalInput in) { Goal g = new Goal(); g.title = in.title(); g.area = in.area(); g.target = in.target(); return repo.save(g); }
    @PatchMapping("/{id}") @Transactional
    Goal update(@PathVariable Long id, @Valid @RequestBody GoalPatch p) {
      Goal g = repo.findById(id).orElseThrow();
      if (p.title() != null) g.title = p.title();
      if (p.area() != null) g.area = p.area();
      if (p.target() != null) g.target = p.target();
      return repo.save(g);
    }
    @DeleteMapping("/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    void remove(@PathVariable Long id) { repo.delete(repo.findById(id).orElseThrow()); }
  }
}
