package com.agiliza.service;

import com.agiliza.domain.User;
import com.agiliza.dto.UserDtos;
import com.agiliza.repo.UserRepository;
import java.util.List;
import java.util.Locale;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("local")
@Transactional
public class UserService {
  public static final long DEMO_USER_ID = 1L;
  private final UserRepository repo;
  public UserService(UserRepository repo) { this.repo = repo; }
  @Transactional(readOnly=true)
  public User require(Long id) { return repo.findById(id).orElseThrow(); }
  @Transactional(readOnly=true)
  public List<UserDtos.View> list() { return repo.findAll().stream().map(UserDtos.View::of).toList(); }
  public UserDtos.View create(UserDtos.Create input) {
    String name = input.name().strip();
    String email = input.email().strip().toLowerCase(Locale.ROOT);
    if (name.length() < 2) throw new IllegalArgumentException("Nome inválido");
    if (repo.existsByEmailIgnoreCase(email)) throw new DataIntegrityViolationException("E-mail já cadastrado");
    User u = new User();
    u.name = name; u.email = email; u.energy = "Alta"; u.emailNotifications = false;
    return UserDtos.View.of(repo.saveAndFlush(u));
  }
}
