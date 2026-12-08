package com.agiliza;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class ApiProfileIntegrationTest {
  @Autowired MockMvc mvc;
  @Autowired ApplicationContext context;

  @Test void onlyTheOfficialApiIsAvailableWithoutTheLocalProfile() throws Exception {
    org.junit.jupiter.api.Assertions.assertFalse(context.containsBean("userRepository"));
    mvc.perform(get("/api/health")).andExpect(status().isOk());
    mvc.perform(get("/api/tasks")).andExpect(status().isUnauthorized());
    mvc.perform(get("/tarefas")).andExpect(status().isNotFound());
    mvc.perform(get("/usuarios")).andExpect(status().isNotFound());
    mvc.perform(get("/usuarios/me")).andExpect(status().isNotFound());
    mvc.perform(post("/auth/login")).andExpect(status().isNotFound());
    mvc.perform(get("/compromissos")).andExpect(status().isNotFound());
    mvc.perform(get("/areas")).andExpect(status().isNotFound());
    mvc.perform(get("/entrada")).andExpect(status().isNotFound());
    mvc.perform(get("/metas")).andExpect(status().isNotFound());
  }
}
