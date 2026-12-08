package com.agiliza.dto;

import com.agiliza.domain.User;
import jakarta.validation.constraints.*;

public final class UserDtos {
  private UserDtos() {}
  public record Create(@NotBlank @Size(min=2, max=120) String name,
                       @NotBlank @Email @Size(max=200) String email) {}
  public record View(Long id, String name, String email) {
    public static View of(User user) { return new View(user.id, user.name, user.email); }
  }
}
