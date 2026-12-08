package com.agiliza;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class ApiTaskExecutionIntegrationTest {
  @Autowired MockMvc mvc;
  @Autowired ObjectMapper json;

  private String registerAndGetToken() throws Exception {
    MvcResult result = mvc.perform(post("/api/auth/register")
        .contentType(MediaType.APPLICATION_JSON)
        .content("{\"name\":\"Timer User\",\"email\":\"timer@example.com\",\"password\":\"password-123\"}"))
        .andExpect(status().isCreated())
        .andReturn();
    return json.readTree(result.getResponse().getContentAsString()).get("token").asText();
  }

  @Test void timerAndSubtasksPersistAndReturnCanonicalTaskData() throws Exception {
    String token = registerAndGetToken();
    String authorization = "Bearer " + token;

    mvc.perform(get("/api/areas").header("Authorization", authorization))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.areas.length()").value(6));

    MvcResult created = mvc.perform(post("/api/tasks")
        .header("Authorization", authorization)
        .contentType(MediaType.APPLICATION_JSON)
        .content("""
            {"title":"Estudar para prova","description":"Revisar o conteúdo","area":"Estudos",
             "date":"2026-11-18","startTime":"09:00","dueTime":"17:30","duration":45,
             "priority":"Alta","criticality":"Média","complexity":"Média"}
            """))
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.task.title").value("Estudar para prova"))
        .andExpect(jsonPath("$.task.areaId").isNumber())
        .andExpect(jsonPath("$.task.dueTime").value("17:30"))
        .andExpect(jsonPath("$.task.subtasks").isArray())
        .andReturn();
    long taskId = json.readTree(created.getResponse().getContentAsString()).path("task").path("id").asLong();

    mvc.perform(post("/api/tasks/{taskId}/timer/start", taskId).header("Authorization", authorization))
        .andExpect(status().isNoContent());
    mvc.perform(get("/api/tasks").header("Authorization", authorization))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.tasks[0].status").value("Em andamento"))
        .andExpect(jsonPath("$.tasks[0].timerStartedAt").isNotEmpty());

    Thread.sleep(1100);
    mvc.perform(post("/api/tasks/{taskId}/timer/pause", taskId).header("Authorization", authorization))
        .andExpect(status().isNoContent());
    mvc.perform(get("/api/tasks").header("Authorization", authorization))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.tasks[0].status").value("Pausada"))
        .andExpect(jsonPath("$.tasks[0].timerStartedAt").doesNotExist());

    MvcResult subtask = mvc.perform(post("/api/tasks/{taskId}/subtasks", taskId)
        .header("Authorization", authorization)
        .contentType(MediaType.APPLICATION_JSON)
        .content("{\"title\":\"Resolver exercícios\"}"))
        .andExpect(status().isCreated())
        .andReturn();
    JsonNode subtaskJson = json.readTree(subtask.getResponse().getContentAsString()).path("subtask");
    mvc.perform(patch("/api/tasks/{taskId}/subtasks/{subtaskId}", taskId, subtaskJson.path("id").asLong())
        .header("Authorization", authorization)
        .contentType(MediaType.APPLICATION_JSON)
        .content("{\"done\":true}"))
        .andExpect(status().isNoContent());

    MvcResult listed = mvc.perform(get("/api/tasks").header("Authorization", authorization))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.tasks[0].status").value("Concluída"))
        .andExpect(jsonPath("$.tasks[0].subtasks[0].done").value(true))
        .andReturn();
    JsonNode task = json.readTree(listed.getResponse().getContentAsString()).path("tasks").path(0);
    assertTrue(task.path("spentSeconds").asInt() >= 1);
    assertEquals(task.path("spentSeconds").asInt() / 60, task.path("spent").asInt());

    mvc.perform(get("/api/tasks/{taskId}/history", taskId).header("Authorization", authorization))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.events.length()").value(5))
        .andExpect(jsonPath("$.sessions.length()").value(1));
  }

  @Test void duplicateAreaNameIsRejectedWithoutRequiringDatabaseUniqueIndex() throws Exception {
    String authorization = "Bearer " + registerAndGetToken();

    mvc.perform(get("/api/areas").header("Authorization", authorization))
        .andExpect(status().isOk());

    mvc.perform(post("/api/areas")
        .header("Authorization", authorization)
        .contentType(MediaType.APPLICATION_JSON)
        .content("{\"name\":\"Estudos\"}"))
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.field").value("name"));
  }

  @Test void recurringTasksGenerateDailyWeeklyAndMonthlyOccurrences() throws Exception {
    String authorization = "Bearer " + registerAndGetToken();

    mvc.perform(post("/api/tasks")
        .header("Authorization", authorization)
        .contentType(MediaType.APPLICATION_JSON)
        .content("""
            {"title":"Revisão diária","date":"2026-11-18","area":"Estudos",
             "recurrence":{"frequency":"diaria","interval":2,"endDate":"2026-11-23"}}
            """))
        .andExpect(status().isCreated());

    mvc.perform(post("/api/tasks")
        .header("Authorization", authorization)
        .contentType(MediaType.APPLICATION_JSON)
        .content("""
            {"title":"Reunião semanal","date":"2026-11-18","area":"Trabalho",
             "recurrence":{"frequency":"semanal","interval":1,"endDate":"2026-11-29","weekDays":[3,5]}}
            """))
        .andExpect(status().isCreated());

    mvc.perform(post("/api/tasks")
        .header("Authorization", authorization)
        .contentType(MediaType.APPLICATION_JSON)
        .content("""
            {"title":"Fechamento mensal","date":"2026-01-31","area":"Pessoal",
             "recurrence":{"frequency":"mensal","interval":1,"endDate":"2026-04-30"}}
            """))
        .andExpect(status().isCreated());

    JsonNode tasks = json.readTree(mvc.perform(get("/api/tasks").header("Authorization", authorization))
        .andExpect(status().isOk())
        .andReturn()
        .getResponse()
        .getContentAsString()).path("tasks");

    assertEquals(11, tasks.size());
    assertEquals(3, countTitles(tasks, "Revisão diária"));
    assertEquals(4, countTitles(tasks, "Reunião semanal"));
    assertEquals(4, countTitles(tasks, "Fechamento mensal"));
    assertTrue(containsDate(tasks, "Fechamento mensal", "2026-02-28"));
  }

  private long countTitles(JsonNode tasks, String title) {
    long count = 0;
    for (JsonNode task : tasks) if (title.equals(task.path("title").asText())) count++;
    return count;
  }

  private boolean containsDate(JsonNode tasks, String title, String date) {
    for (JsonNode task : tasks)
      if (title.equals(task.path("title").asText()) && date.equals(task.path("date").asText())) return true;
    return false;
  }
}
