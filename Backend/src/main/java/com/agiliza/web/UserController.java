package com.agiliza.web;

import com.agiliza.domain.User;
import com.agiliza.repo.UserRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/**
 * DEVELOPMENT ONLY: no real authentication. Every request acts as the fixed user id 1,
 * and login returns a placeholder token. Do not expose this service publicly.
 */
@RestController
@Profile("local")
public class UserController {
  static final long FIXED_USER = 1L;
  public record Profile(@NotBlank String name, @NotBlank @Email String email) {}
  public record Preferences(@NotNull @Pattern(regexp = Patterns.LEVEL) String energy, @NotNull Boolean emailNotifications) {}
  public record LoginInput(@NotBlank @Email String email, @NotBlank String password) {}
  public record RegisterInput(@NotBlank String name, @NotBlank @Email String email, @NotBlank String password) {}
  public record EmailInput(@NotBlank @Email String email) {}
  public record Session(String accessToken, Profile user) {}

  private final UserRepository repo;
  private final com.agiliza.service.UserService users;
  public UserController(UserRepository repo, com.agiliza.service.UserService users) { this.repo = repo; this.users = users; }
  private User me() { return repo.findById(FIXED_USER).orElseThrow(); }
  private static Profile profile(User u) { return new Profile(u.name, u.email); }

  @GetMapping("/usuarios/me") public Profile get() { return profile(me()); }

  @PatchMapping("/usuarios/me") @Transactional
  public Profile update(@Valid @RequestBody Profile in) { User u = me(); u.name = in.name(); u.email = in.email(); return profile(repo.save(u)); }

  @GetMapping("/usuarios/me/configuracoes")
  public Preferences prefs() { User u = me(); return new Preferences(u.energy, u.emailNotifications); }

  @PutMapping("/usuarios/me/configuracoes") @Transactional
  public Preferences savePrefs(@Valid @RequestBody Preferences in) {
    User u = me(); u.energy = in.energy(); u.emailNotifications = in.emailNotifications(); repo.save(u);
    return in;
  }

  @PostMapping("/auth/login")
  public Session login(@Valid @RequestBody LoginInput in) { return new Session("dev-token", profile(me())); }

  @PostMapping("/auth/cadastro") @ResponseStatus(HttpStatus.CREATED) @Transactional
  public Profile register(@Valid @RequestBody RegisterInput in) {
    var u = users.create(new com.agiliza.dto.UserDtos.Create(in.name(), in.email()));
    return new Profile(u.name(), u.email());
  }

  @PostMapping("/auth/recuperar-senha") @ResponseStatus(HttpStatus.NO_CONTENT)
  public void recover(@Valid @RequestBody EmailInput in) { /* no email sending in dev mode */ }
}
