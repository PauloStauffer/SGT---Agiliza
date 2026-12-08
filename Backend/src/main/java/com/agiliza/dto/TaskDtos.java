package com.agiliza.dto;

import com.agiliza.domain.Task;
import com.agiliza.web.Patterns;
import jakarta.validation.constraints.*;

public final class TaskDtos {
  private TaskDtos() {}
  public record View(Long id, String title, String area, Integer duration, String priority,
                     String complexity, String status, String date, String startTime, Long userId) {
    public static View of(Task t) {
      return new View(t.id, t.title, t.area, t.duration, t.priority, t.complexity,
                      t.status, t.date.toString(), t.startTime, t.user.id);
    }
  }
  public record Create(
      @NotBlank @Size(max=200) String title, @NotBlank @Size(max=80) String area,
      @NotNull @Positive Integer duration,
      @NotNull @Pattern(regexp=Patterns.PRIORITY) String priority,
      @NotNull @Pattern(regexp=Patterns.LEVEL) String complexity,
      @NotNull @Pattern(regexp=Patterns.STATUS) String status,
      @NotNull @Pattern(regexp=Patterns.DATE) String date,
      @NotNull @Pattern(regexp=Patterns.TIME_OR_EMPTY) String startTime) {}
  public record Patch(
      @Size(min=1,max=200) @Pattern(regexp="(?s).*\\S.*") String title,
      @Size(min=1,max=80) @Pattern(regexp="(?s).*\\S.*") String area,
      @Positive Integer duration,
      @Pattern(regexp=Patterns.PRIORITY) String priority,
      @Pattern(regexp=Patterns.LEVEL) String complexity,
      @Pattern(regexp=Patterns.STATUS) String status,
      @Pattern(regexp=Patterns.DATE) String date,
      @Pattern(regexp=Patterns.TIME_OR_EMPTY) String startTime) {}
}
