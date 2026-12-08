package com.agiliza.web;

import com.agiliza.domain.Appointment;
import com.agiliza.repo.AppointmentRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.LocalDate;
import java.util.List;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController @RequestMapping("/compromissos")
@Profile("local")
public class AppointmentController {
  public record AppointmentDto(Long id, String title, String area, String date, String startTime, String endTime) {
    static AppointmentDto of(Appointment a) { return new AppointmentDto(a.id, a.title, a.area, a.date.toString(), a.startTime, a.endTime); }
  }
  public record AppointmentInput(@NotBlank String title, @NotBlank String area,
      @NotNull @Pattern(regexp = Patterns.DATE) String date,
      @NotNull @Pattern(regexp = Patterns.TIME) String startTime,
      @NotNull @Pattern(regexp = Patterns.TIME) String endTime) {}
  public record AppointmentPatch(@Size(min = 1) String title, @Size(min = 1) String area,
      @Pattern(regexp = Patterns.DATE) String date,
      @Pattern(regexp = Patterns.TIME) String startTime,
      @Pattern(regexp = Patterns.TIME) String endTime) {}

  private final AppointmentRepository repo;
  public AppointmentController(AppointmentRepository repo) { this.repo = repo; }

  private static void checkOrder(Appointment a) {
    // "HH:mm" strings compare correctly in lexical order.
    if (a.endTime.compareTo(a.startTime) <= 0) throw new IllegalArgumentException("Término deve ser após o início.");
  }

  @GetMapping public List<AppointmentDto> list() { return repo.findAll().stream().map(AppointmentDto::of).toList(); }

  @PostMapping @ResponseStatus(HttpStatus.CREATED)
  public AppointmentDto create(@Valid @RequestBody AppointmentInput in) {
    Appointment a = new Appointment();
    a.title = in.title(); a.area = in.area(); a.date = LocalDate.parse(in.date()); a.startTime = in.startTime(); a.endTime = in.endTime();
    checkOrder(a);
    return AppointmentDto.of(repo.save(a));
  }

  @PatchMapping("/{id}") @Transactional
  public AppointmentDto update(@PathVariable Long id, @Valid @RequestBody AppointmentPatch p) {
    Appointment a = repo.findById(id).orElseThrow();
    if (p.title() != null) a.title = p.title();
    if (p.area() != null) a.area = p.area();
    if (p.date() != null) a.date = LocalDate.parse(p.date());
    if (p.startTime() != null) a.startTime = p.startTime();
    if (p.endTime() != null) a.endTime = p.endTime();
    checkOrder(a);
    return AppointmentDto.of(repo.save(a));
  }

  @DeleteMapping("/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
  public void remove(@PathVariable Long id) { repo.delete(repo.findById(id).orElseThrow()); }
}
