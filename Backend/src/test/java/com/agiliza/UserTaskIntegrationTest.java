package com.agiliza;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.test.context.ActiveProfiles;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest @AutoConfigureMockMvc @Transactional
@ActiveProfiles("local")
class UserTaskIntegrationTest {
  @Autowired MockMvc mvc;
  @Autowired ObjectMapper json;
  @Autowired JdbcTemplate jdbc;

  @BeforeEach void ensureDemoUser() {
    Integer existing = jdbc.queryForObject(
        "SELECT COUNT(*) FROM legacy.usuario WHERE id=1", Integer.class);
    if (existing == 0) {
      jdbc.update(
          "INSERT INTO legacy.usuario (id, name, email, energy, email_notifications) "
              + "VALUES (1, 'Paulo', 'paulo@example.com', 'Alta', FALSE)");
      jdbc.execute("ALTER TABLE legacy.usuario ALTER COLUMN id RESTART WITH 2");
    }
  }

  @Test void legacyJpaTablesUseTheirOwnSchema() {
    assertEquals(1, jdbc.queryForObject(
        "SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES "
            + "WHERE UPPER(TABLE_SCHEMA)='LEGACY' AND UPPER(TABLE_NAME)='USUARIO'",
        Integer.class));
    assertEquals(1, jdbc.queryForObject(
        "SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES "
            + "WHERE UPPER(TABLE_SCHEMA)='DBO' AND UPPER(TABLE_NAME)='USUARIO'",
        Integer.class));
  }

  private long user(String name, String email) throws Exception {
    var result = mvc.perform(post("/usuarios").contentType("application/json")
        .content(json.writeValueAsString(java.util.Map.of("name",name,"email",email))))
        .andExpect(status().isCreated()).andReturn();
    return json.readTree(result.getResponse().getContentAsString()).get("id").asLong();
  }
  private String task(int duration, String date) {
    return """
      {"title":"Criar tarefa real","area":"Trabalho","duration":%d,"priority":"Alta",
       "complexity":"Média","status":"Não iniciada","date":"%s","startTime":"10:00"}
      """.formatted(duration, date);
  }
  @Test void createReadUpdateAndDeleteTaskForNewUser() throws Exception {
    long owner=user("Ana Teste","ana.test@example.com");
    long other=user("Bruno Teste","bruno.test@example.com");
    var result=mvc.perform(post("/usuarios/"+owner+"/tarefas").contentType("application/json")
        .content(task(30,"2026-11-03"))).andExpect(status().isCreated())
        .andExpect(jsonPath("$.userId").value(owner)).andReturn();
    long id=json.readTree(result.getResponse().getContentAsString()).get("id").asLong();
    mvc.perform(get("/usuarios/"+owner+"/tarefas"))
        .andExpect(jsonPath("$[0].title").value("Criar tarefa real"));
    mvc.perform(get("/usuarios/"+other+"/tarefas")).andExpect(content().json("[]"));
    mvc.perform(get("/usuarios/"+other+"/tarefas/"+id)).andExpect(status().isNotFound());
    mvc.perform(patch("/usuarios/"+other+"/tarefas/"+id).contentType("application/json")
        .content("{\"status\":\"Concluída\"}")).andExpect(status().isNotFound());
    mvc.perform(delete("/usuarios/"+other+"/tarefas/"+id)).andExpect(status().isNotFound());
    mvc.perform(patch("/usuarios/"+owner+"/tarefas/"+id).contentType("application/json")
        .content("{\"status\":\"Concluída\"}")).andExpect(status().isOk());
    mvc.perform(get("/usuarios/"+owner+"/tarefas/"+id))
        .andExpect(jsonPath("$.status").value("Concluída"));
    mvc.perform(delete("/usuarios/"+owner+"/tarefas/"+id)).andExpect(status().isNoContent());
    mvc.perform(get("/usuarios/"+owner+"/tarefas/"+id)).andExpect(status().isNotFound());
  }
  @Test void duplicateEmailIsRejectedIgnoringCase() throws Exception {
    user("Ana","dup@example.com");
    mvc.perform(post("/usuarios").contentType("application/json")
        .content("{\"name\":\"Outra Ana\",\"email\":\"DUP@example.com\"}"))
        .andExpect(status().isConflict());
  }
  @Test void invalidDurationIsRejected() throws Exception {
    mvc.perform(post("/tarefas").contentType("application/json").content(task(0,"2026-11-03")))
        .andExpect(status().isBadRequest());
  }
  @Test void invalidCalendarDateIsRejected() throws Exception {
    mvc.perform(post("/tarefas").contentType("application/json").content(task(30,"2026-02-30")))
        .andExpect(status().isBadRequest());
  }
  @Test void unknownUserCannotReceiveTask() throws Exception {
    mvc.perform(post("/usuarios/999999/tarefas").contentType("application/json").content(task(30,"2026-11-03")))
        .andExpect(status().isNotFound());
  }
  @Test void legacyTaskEndpointKeepsDemoUser() throws Exception {
    mvc.perform(post("/tarefas").contentType("application/json").content(task(30,"2026-11-03")))
        .andExpect(status().isCreated()).andExpect(jsonPath("$.userId").value(1));
  }
  @Test void registrationCreatesUserWithoutOverwritingDemoProfile() throws Exception {
    mvc.perform(post("/auth/cadastro").contentType("application/json")
        .content("{\"name\":\"Novo Usuário\",\"email\":\"novo@example.com\",\"password\":\"local-demo-only\"}"))
        .andExpect(status().isCreated()).andExpect(jsonPath("$.name").value("Novo Usuário"));
    mvc.perform(get("/usuarios/me")).andExpect(jsonPath("$.name").value("Paulo"));
  }
}
