package com.agiliza.web;

import com.agiliza.dto.UserDtos;
import com.agiliza.service.UserService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

/** Local development API only: user selection is NOT authentication. */
@RestController
@Profile("local")
@RequestMapping("/usuarios")
public class UsersController {
  private final UserService users;
  public UsersController(UserService users) { this.users = users; }
  @GetMapping public List<UserDtos.View> list() { return users.list(); }
  @GetMapping("/{id}") public UserDtos.View get(@PathVariable Long id) {
    return UserDtos.View.of(users.require(id));
  }
  @PostMapping @ResponseStatus(HttpStatus.CREATED)
  public UserDtos.View create(@Valid @RequestBody UserDtos.Create input) { return users.create(input); }
}
