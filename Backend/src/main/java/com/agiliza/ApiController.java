package com.agiliza;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.agiliza.security.AuthInterceptor;
import com.agiliza.security.PasswordHasher;
import java.security.SecureRandom;
import java.sql.PreparedStatement;
import java.sql.Statement;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.*;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class ApiController {
    private static final TypeReference<Map<String, Object>> JSON_OBJECT = new TypeReference<Map<String, Object>>() {};
    private final JdbcTemplate db;
    private final ObjectMapper json;
    private final SecureRandom random = new SecureRandom();
    public ApiController(JdbcTemplate db, ObjectMapper json) { this.db = db; this.json = json; }

    @GetMapping("/health")
    public ResponseEntity<Map<String, Object>> health() {
        try {
            db.queryForObject("SELECT 1", Integer.class);
            return ResponseEntity.ok(map("status", "ok", "database", "connected"));
        } catch (DataAccessException ex) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(map("status", "error", "database", "unavailable"));
        }
    }

    @PostMapping("/auth/register")
    public ResponseEntity<?> register(@RequestBody Map<String, Object> body) {
        String name = text(body, "name").trim(), email = text(body, "email").trim().toLowerCase(), password = text(body, "password");
        if (name.length() < 2 || name.length() > 255) return error("Informe um nome entre 2 e 255 caracteres.", "name");
        if (!email.matches("^\\S+@\\S+\\.\\S+$") || email.length() > 255) return error("Informe um e-mail válido.", "email");
        if (password.length() < 8 || password.length() > 128) return error("Use uma senha entre 8 e 128 caracteres.", "password");
        try {
            long id = insertId("INSERT INTO dbo.usuario(nome,email,senha) VALUES(?,?,?)",
                    name, email, PasswordHasher.hash(password));
            ensureDefaultAreas(id);
            return ResponseEntity.status(201).body(map("user", user(id, name, email), "token", createSession(id)));
        } catch (DuplicateKeyException ex) { return ResponseEntity.status(409).body(map("message", "Este e-mail já está cadastrado.", "field", "email")); }
    }

    @PostMapping("/auth/login")
    public ResponseEntity<?> login(@RequestBody Map<String, Object> body) {
        String email = text(body, "email").trim().toLowerCase(), password = text(body, "password");
        List<Map<String,Object>> rows = db.queryForList("SELECT id_usuario,nome,email,senha FROM dbo.usuario WHERE email=?", email);
        if (rows.isEmpty() || !PasswordHasher.matches(password, String.valueOf(rows.get(0).get("senha"))))
            return ResponseEntity.status(401).body(map("message", "E-mail ou senha incorretos."));
        Map<String,Object> row = rows.get(0); long id = ((Number) row.get("id_usuario")).longValue();
        return ResponseEntity.ok(map("user", user(id, String.valueOf(row.get("nome")), String.valueOf(row.get("email"))), "token", createSession(id)));
    }

    @GetMapping("/auth/me")
    public Map<String,Object> me(HttpServletRequest req) { return map("user", req.getAttribute("user")); }

    @PatchMapping("/account/profile")
    public Map<String,Object> profile(@RequestBody Map<String,Object> body, HttpServletRequest req) {
        String name = text(body, "name").trim(), email = text(body, "email").trim().toLowerCase();
        if (name.length() < 2 || name.length() > 255) throw new IllegalArgumentException("Informe um nome válido.");
        if (!email.matches("^\\S+@\\S+\\.\\S+$") || email.length() > 255) throw new IllegalArgumentException("Informe um e-mail válido.");
        db.update("UPDATE dbo.usuario SET nome=?, email=?, curso=?, bio=?, fuso_horario=?, idioma=? WHERE id_usuario=?",
                name, email, nullable(body.get("course")), nullable(body.get("bio")),
                valueOr(body, "timeZone", "America/Sao_Paulo"), valueOr(body, "language", "pt-BR"), id(req));
        return map("user", userProfile(id(req)));
    }

    @PutMapping("/auth/password")
    public ResponseEntity<?> changePassword(@RequestBody Map<String,Object> body, HttpServletRequest req) {
        String current = text(body, "currentPassword"), next = text(body, "newPassword");
        Map<String,Object> currentUser = db.queryForMap("SELECT senha FROM dbo.usuario WHERE id_usuario=?", id(req));
        if (!PasswordHasher.matches(current, String.valueOf(currentUser.get("senha"))))
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(map("message", "A senha atual está incorreta.", "field", "currentPassword"));
        if (next.length() < 8 || next.length() > 128)
            return error("A nova senha deve ter entre 8 e 128 caracteres.", "newPassword");
        db.update("UPDATE dbo.usuario SET senha=? WHERE id_usuario=?", PasswordHasher.hash(next), id(req));
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/account")
    @Transactional
    public ResponseEntity<?> deleteAccount(@RequestBody Map<String,Object> body, HttpServletRequest req) {
        Map<String,Object> currentUser = db.queryForMap("SELECT senha FROM dbo.usuario WHERE id_usuario=?", id(req));
        if (!PasswordHasher.matches(text(body, "password"), String.valueOf(currentUser.get("senha"))))
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(map("message", "A senha está incorreta.", "field", "password"));
        long uid = id(req);
        db.update("DELETE FROM dbo.sessao_usuario WHERE id_usuario_fk=?", uid);
        db.update("DELETE FROM dbo.preferencia_usuario WHERE id_usuario_fk=?", uid);
        db.update("DELETE FROM dbo.compromisso WHERE id_usuario_fk=?", uid);
        db.update("DELETE FROM dbo.subtarefa WHERE id_tarefa_fk IN (SELECT id_tarefa_pk FROM dbo.tarefa WHERE id_usuario_fk=?)", uid);
        db.update("DELETE FROM dbo.tarefa WHERE id_usuario_fk=?", uid);
        db.update("DELETE FROM dbo.meta WHERE id_usuario_fk=?", uid);
        db.update("DELETE FROM dbo.area_da_vida WHERE id_usuario_fk=?", uid);
        db.update("DELETE FROM dbo.usuario WHERE id_usuario=?", uid);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/auth/logout")
    public ResponseEntity<Void> logout(HttpServletRequest req) {
        db.update("DELETE FROM dbo.sessao_usuario WHERE token_hash=?", req.getAttribute("tokenHash")); return ResponseEntity.noContent().build();
    }

    @GetMapping("/areas")
    public Map<String,Object> areas(HttpServletRequest req) {
        long uid = id(req);
        ensureDefaultAreas(uid);
        return map("areas", db.queryForList("SELECT a.id_area_pk id,a.nome name,a.cor color,a.predefinida predefined,COUNT(t.id_tarefa_pk) taskCount FROM dbo.area_da_vida a LEFT JOIN dbo.tarefa t ON t.id_area_fk=a.id_area_pk WHERE a.id_usuario_fk=? GROUP BY a.id_area_pk,a.nome,a.cor,a.predefinida ORDER BY a.nome", uid));
    }

    @PostMapping("/areas")
    public ResponseEntity<?> addArea(@RequestBody Map<String,Object> b, HttpServletRequest req) {
        String name=text(b,"name").trim(); if(name.isEmpty()||name.length()>255)return error("Informe um nome de área válido.","name");
        long userId = id(req);
        if (db.queryForObject("SELECT COUNT(*) FROM dbo.area_da_vida WHERE id_usuario_fk=? AND nome=?",
                Integer.class, userId, name) > 0)
            return ResponseEntity.status(HttpStatus.CONFLICT).body(map("message", "Já existe uma área com esse nome.", "field", "name"));
        Long id;
        try {
            id=insertId("INSERT INTO dbo.area_da_vida(id_usuario_fk,nome,cor) VALUES(?,?,?)",userId,name,b.get("color"));
        } catch (DuplicateKeyException ex) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(map("message", "Já existe uma área com esse nome.", "field", "name"));
        }
        return ResponseEntity.status(201).body(map("area",map("id",id,"name",name,"color",b.get("color"),"taskCount",0)));
    }

    @PatchMapping("/areas/{areaId}")
    public ResponseEntity<?> updateArea(@PathVariable long areaId, @RequestBody Map<String,Object> body, HttpServletRequest req) {
        long userId = id(req);
        if (db.queryForObject("SELECT COUNT(*) FROM dbo.area_da_vida WHERE id_area_pk=? AND id_usuario_fk=?", Integer.class, areaId, userId) == 0)
            return ResponseEntity.notFound().build();
        if (body.containsKey("name")) {
            String name = text(body, "name").trim();
            if (name.isEmpty() || name.length() > 255) return error("Informe um nome de área válido.", "name");
            try {
                db.update("UPDATE dbo.area_da_vida SET nome=? WHERE id_area_pk=? AND id_usuario_fk=?", name, areaId, userId);
            } catch (DuplicateKeyException ex) {
                return ResponseEntity.status(HttpStatus.CONFLICT).body(map("message", "Já existe uma área com esse nome.", "field", "name"));
            }
        }
        if (body.containsKey("color"))
            db.update("UPDATE dbo.area_da_vida SET cor=? WHERE id_area_pk=? AND id_usuario_fk=?", nullable(body.get("color")), areaId, userId);
        return ResponseEntity.ok(map("area", db.queryForMap(
                "SELECT a.id_area_pk id,a.nome name,a.cor color,a.predefinida predefined," +
                "(SELECT COUNT(*) FROM dbo.tarefa t WHERE t.id_area_fk=a.id_area_pk) taskCount " +
                "FROM dbo.area_da_vida a WHERE a.id_area_pk=? AND a.id_usuario_fk=?", areaId, userId)));
    }

    @DeleteMapping("/areas/{areaId}")
    @Transactional
    public ResponseEntity<Void> deleteArea(@PathVariable long areaId, HttpServletRequest req) {
        long userId = id(req);
        db.update("UPDATE dbo.tarefa SET id_area_fk=NULL WHERE id_area_fk=? AND id_usuario_fk=?", areaId, userId);
        db.update("UPDATE dbo.meta SET id_area_fk=NULL WHERE id_area_fk=? AND id_usuario_fk=?", areaId, userId);
        db.update("UPDATE dbo.compromisso SET id_area_fk=NULL WHERE id_area_fk=? AND id_usuario_fk=?", areaId, userId);
        db.update("DELETE FROM dbo.area_da_vida WHERE id_area_pk=? AND id_usuario_fk=?", areaId, userId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/appointments")
    public Map<String,Object> appointments(HttpServletRequest req) {
        return map("appointments", db.queryForList(
                "SELECT c.id_compromisso_pk id,c.titulo title,c.descricao description,CAST(c.data AS varchar(10)) date," +
                "CAST(c.horario_inicio AS varchar(5)) time,CAST(c.horario_fim AS varchar(5)) endTime," +
                "COALESCE(a.nome,'') area,c.id_area_fk areaId FROM dbo.compromisso c " +
                "LEFT JOIN dbo.area_da_vida a ON a.id_area_pk=c.id_area_fk WHERE c.id_usuario_fk=? " +
                "ORDER BY c.data,c.horario_inicio", id(req)));
    }

    @PostMapping("/appointments")
    public ResponseEntity<?> addAppointment(@RequestBody Map<String,Object> body, HttpServletRequest req) {
        String title=text(body,"title").trim(), date=text(body,"date"), time=text(body,"time"), endTime=text(body,"endTime");
        if (title.isEmpty() || date.isEmpty() || time.isEmpty() || endTime.isEmpty())
            return error("Preencha título, data, início e fim do compromisso.", "title");
        Long areaId = areaId(body.get("areaId"), body.get("area"), id(req));
        Long appointmentId = insertId(
                "INSERT INTO dbo.compromisso(id_usuario_fk,id_area_fk,titulo,descricao,data,horario_inicio,horario_fim) VALUES(?,?,?,?,?,?,?)",
                id(req), areaId, title, nullable(body.get("description")), dateOrNull(date), timeOrNull(time), timeOrNull(endTime));
        return ResponseEntity.status(201).body(map("appointment", db.queryForMap(
                "SELECT c.id_compromisso_pk id,c.titulo title,c.descricao description,CAST(c.data AS varchar(10)) date," +
                "CAST(c.horario_inicio AS varchar(5)) time,CAST(c.horario_fim AS varchar(5)) endTime," +
                "COALESCE(a.nome,'') area,c.id_area_fk areaId FROM dbo.compromisso c LEFT JOIN dbo.area_da_vida a ON a.id_area_pk=c.id_area_fk WHERE c.id_compromisso_pk=?",
                appointmentId)));
    }

    @PatchMapping("/appointments/{appointmentId}")
    public ResponseEntity<?> updateAppointment(@PathVariable long appointmentId, @RequestBody Map<String,Object> body, HttpServletRequest req) {
        long userId = id(req);
        if (db.queryForObject("SELECT COUNT(*) FROM dbo.compromisso WHERE id_compromisso_pk=? AND id_usuario_fk=?", Integer.class, appointmentId, userId) == 0)
            return ResponseEntity.notFound().build();
        StringBuilder sql = new StringBuilder("UPDATE dbo.compromisso SET ");
        List<Object> args = new ArrayList<>();
        appendUpdate(sql, args, body, "title", "titulo", true);
        appendUpdate(sql, args, body, "description", "descricao", false);
        appendUpdate(sql, args, body, "date", "data", false);
        appendUpdate(sql, args, body, "time", "horario_inicio", false);
        appendUpdate(sql, args, body, "endTime", "horario_fim", false);
        if (body.containsKey("areaId") || body.containsKey("area")) {
            appendAssignment(sql, args, "id_area_fk", areaId(body.get("areaId"), body.get("area"), userId));
        }
        if (!args.isEmpty()) {
            sql.setLength(sql.length() - 2);
            sql.append(" WHERE id_compromisso_pk=? AND id_usuario_fk=?");
            args.add(appointmentId);
            args.add(userId);
            db.update(sql.toString(), args.toArray());
        }
        return ResponseEntity.ok(map("appointment", db.queryForMap(
                "SELECT c.id_compromisso_pk id,c.titulo title,c.descricao description,CAST(c.data AS varchar(10)) date," +
                "CAST(c.horario_inicio AS varchar(5)) time,CAST(c.horario_fim AS varchar(5)) endTime," +
                "COALESCE(a.nome,'') area,c.id_area_fk areaId FROM dbo.compromisso c LEFT JOIN dbo.area_da_vida a ON a.id_area_pk=c.id_area_fk WHERE c.id_compromisso_pk=?",
                appointmentId)));
    }

    @DeleteMapping("/appointments/{appointmentId}")
    public ResponseEntity<Void> deleteAppointment(@PathVariable long appointmentId, HttpServletRequest req) {
        db.update("DELETE FROM dbo.compromisso WHERE id_compromisso_pk=? AND id_usuario_fk=?", appointmentId, id(req));
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/goals")
    public Map<String,Object> goals(HttpServletRequest req) {
        return map("goals", db.queryForList(
                "SELECT m.id_meta_pk id,m.titulo title,COALESCE(a.nome,'') area," +
                "COALESCE(CAST(m.data_alvo AS varchar(10)),'') target FROM dbo.meta m " +
                "LEFT JOIN dbo.area_da_vida a ON a.id_area_pk=m.id_area_fk WHERE m.id_usuario_fk=? ORDER BY m.criada_em", id(req)));
    }

    @PostMapping("/goals")
    public ResponseEntity<?> addGoal(@RequestBody Map<String,Object> body, HttpServletRequest req) {
        String title=text(body,"title").trim();
        if (title.isEmpty()) return error("Informe um título válido.", "title");
        Long goalId = insertId("INSERT INTO dbo.meta(id_usuario_fk,id_area_fk,titulo,data_alvo) VALUES(?,?,?,?)",
                id(req), areaId(body.get("areaId"), body.get("area"), id(req)), title, dateOrNull(body.get("target")));
        return ResponseEntity.status(201).body(map("goal", db.queryForMap(
                "SELECT m.id_meta_pk id,m.titulo title,COALESCE(a.nome,'') area," +
                "COALESCE(CAST(m.data_alvo AS varchar(10)),'') target FROM dbo.meta m " +
                "LEFT JOIN dbo.area_da_vida a ON a.id_area_pk=m.id_area_fk WHERE m.id_meta_pk=?", goalId)));
    }

    @PatchMapping("/goals/{goalId}")
    public ResponseEntity<?> updateGoal(@PathVariable long goalId, @RequestBody Map<String,Object> body, HttpServletRequest req) {
        long userId = id(req);
        if (db.queryForObject("SELECT COUNT(*) FROM dbo.meta WHERE id_meta_pk=? AND id_usuario_fk=?", Integer.class, goalId, userId) == 0)
            return ResponseEntity.notFound().build();
        StringBuilder sql = new StringBuilder("UPDATE dbo.meta SET ");
        List<Object> args = new ArrayList<>();
        appendUpdate(sql, args, body, "title", "titulo", true);
        if (body.containsKey("target")) appendAssignment(sql, args, "data_alvo", dateOrNull(body.get("target")));
        if (body.containsKey("areaId") || body.containsKey("area"))
            appendAssignment(sql, args, "id_area_fk", areaId(body.get("areaId"), body.get("area"), userId));
        if (!args.isEmpty()) {
            sql.setLength(sql.length() - 2);
            sql.append(" WHERE id_meta_pk=? AND id_usuario_fk=?");
            args.add(goalId);
            args.add(userId);
            db.update(sql.toString(), args.toArray());
        }
        return ResponseEntity.ok(map("goal", db.queryForMap(
                "SELECT m.id_meta_pk id,m.titulo title,COALESCE(a.nome,'') area," +
                "COALESCE(CAST(m.data_alvo AS varchar(10)),'') target FROM dbo.meta m " +
                "LEFT JOIN dbo.area_da_vida a ON a.id_area_pk=m.id_area_fk WHERE m.id_meta_pk=? AND m.id_usuario_fk=?",
                goalId, userId)));
    }

    @DeleteMapping("/goals/{goalId}")
    @Transactional
    public ResponseEntity<Void> deleteGoal(@PathVariable long goalId, HttpServletRequest req) {
        long userId = id(req);
        db.update("UPDATE dbo.tarefa SET id_meta_fk=NULL WHERE id_meta_fk=? AND id_usuario_fk=?", goalId, userId);
        db.update("DELETE FROM dbo.meta WHERE id_meta_pk=? AND id_usuario_fk=?", goalId, userId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/preferences")
    public Map<String,Object> preferences(HttpServletRequest req) {
        List<Map<String,Object>> rows = db.queryForList(
                "SELECT preferencias_json,disponibilidade_json,perfil_rotina FROM dbo.preferencia_usuario WHERE id_usuario_fk=?",
                id(req));
        if (rows.isEmpty()) return map("preferences", Collections.emptyMap(), "availability", Collections.emptyMap(), "routineProfile", "ambos");
        Map<String,Object> row = rows.get(0);
        return map("preferences", readJsonObject(row.get("preferencias_json")),
                "availability", readJsonObject(row.get("disponibilidade_json")),
                "routineProfile", row.get("perfil_rotina"));
    }

    @PutMapping("/preferences")
    public ResponseEntity<?> savePreferences(@RequestBody Map<String,Object> body, HttpServletRequest req) {
        Object preferences = body.get("preferences"), availability = body.get("availability");
        if (!(preferences instanceof Map)) return error("As preferências devem ser um objeto.", "preferences");
        if (!(availability instanceof Map)) return error("A disponibilidade deve ser um objeto.", "availability");
        String profile = text(body, "routineProfile");
        if (!"estudante".equals(profile) && !"trabalho".equals(profile) && !"ambos".equals(profile))
            return error("Informe um perfil de rotina válido.", "routineProfile");

        String preferencesJson = writeJson((Map<?,?>) preferences);
        String availabilityJson = writeJson((Map<?,?>) availability);
        db.update("MERGE dbo.preferencia_usuario WITH (HOLDLOCK) AS target " +
                "USING (SELECT ? AS id_usuario_fk, ? AS preferencias_json, ? AS disponibilidade_json, ? AS perfil_rotina) AS source " +
                "ON target.id_usuario_fk=source.id_usuario_fk " +
                "WHEN MATCHED THEN UPDATE SET preferencias_json=source.preferencias_json, disponibilidade_json=source.disponibilidade_json, perfil_rotina=source.perfil_rotina " +
                "WHEN NOT MATCHED THEN INSERT (id_usuario_fk,preferencias_json,disponibilidade_json,perfil_rotina) " +
                "VALUES (source.id_usuario_fk,source.preferencias_json,source.disponibilidade_json,source.perfil_rotina);",
                id(req), preferencesJson, availabilityJson, profile);
        return ResponseEntity.ok(map("preferences", preferences, "availability", availability, "routineProfile", profile));
    }

    @GetMapping("/tasks")
    public Map<String,Object> tasks(HttpServletRequest req) {
        long userId = id(req);
        ZoneId zone = userZone(req);
        List<Long> taskIds = db.query(
                "SELECT id_tarefa_pk FROM dbo.tarefa WHERE id_usuario_fk=? ORDER BY data_limite,horario_inicio",
                (rs, row) -> rs.getLong(1), userId);
        List<Map<String,Object>> result = new ArrayList<>();
        for (Long taskId : taskIds) result.add(taskForUser(taskId, userId, zone));
        return map("tasks", result);
    }

    @PostMapping("/tasks")
    @Transactional
    public ResponseEntity<?> addTask(@RequestBody Map<String,Object> body,HttpServletRequest req) {
        String title = text(body, "title").trim();
        if (title.isEmpty() || title.length() > 255) return error("Informe um título válido.", "title");
        int duration = parseIntStrict(body.get("duration"), 30);
        if (duration < 1 || duration > 1440) return error("A duração deve estar entre 1 e 1440 minutos.", "duration");
        String status = valueOr(body, "status", "Não iniciada");
        if (!validTaskStatus(status)) return error("Informe um status válido.", "status");
        long userId = id(req);
        Long areaId = areaId(body.get("areaId"), body.get("area"), userId);
        Long goalId = goalId(body.get("goalId"), userId);
        java.sql.Date date = dateOrNull(body.get("date"));
        Long recurrenceId = createRecurrence(body.get("recurrence"), userId, date);
        List<LocalDate> occurrenceDates = recurrenceId == null
                ? Collections.singletonList(date == null ? null : date.toLocalDate())
                : recurrenceDates(date.toLocalDate(), (Map<?,?>) body.get("recurrence"));
        Long taskId = null;
        for (LocalDate occurrenceDate : occurrenceDates) {
            long createdId = insertTaskRecord(body, userId, areaId, goalId, title, status, duration,
                    occurrenceDate == null ? null : java.sql.Date.valueOf(occurrenceDate), recurrenceId);
            recordTaskEvent(createdId, userId, "criada", recurrenceId == null ? "Tarefa criada." : "Ocorrência recorrente criada.");
            if (taskId == null) taskId = createdId;
        }
        return ResponseEntity.status(201).body(map("task", taskForUser(taskId, userId, userZone(req))));
    }

    @PatchMapping("/tasks/{taskId}")
    @Transactional
    public ResponseEntity<?> updateTask(@PathVariable long taskId, @RequestBody Map<String,Object> body, HttpServletRequest req) {
        long userId = id(req);
        if (db.queryForObject("SELECT COUNT(*) FROM dbo.tarefa WHERE id_tarefa_pk=? AND id_usuario_fk=?", Integer.class, taskId, userId) == 0)
            return ResponseEntity.notFound().build();
        if (body.containsKey("status")) {
            String status = text(body, "status");
            if (!validTaskStatus(status)) return error("Informe um status válido.", "status");
        }
        StringBuilder sql = new StringBuilder("UPDATE dbo.tarefa SET ");
        List<Object> args = new ArrayList<>();
        appendUpdate(sql, args, body, "title", "titulo", true);
        appendUpdate(sql, args, body, "description", "descricao", false);
        appendUpdate(sql, args, body, "priority", "prioridade", false);
        appendUpdate(sql, args, body, "criticality", "criticidade", false);
        appendUpdate(sql, args, body, "complexity", "complexidade", false);
        if (body.containsKey("date")) appendAssignment(sql, args, "data_limite", dateOrNull(body.get("date")));
        if (body.containsKey("startTime")) appendAssignment(sql, args, "horario_inicio", timeOrNull(body.get("startTime")));
        if (body.containsKey("dueTime")) appendAssignment(sql, args, "horario_limite", timeOrNull(body.get("dueTime")));
        if (body.containsKey("duration")) {
            int duration = parseIntStrict(body.get("duration"), -1);
            if (duration < 1 || duration > 1440) return error("A duração deve estar entre 1 e 1440 minutos.", "duration");
            appendAssignment(sql, args, "duracao_estimada", String.valueOf(duration));
        }
        if (body.containsKey("important")) appendAssignment(sql, args, "importante", body.get("important"));
        if (body.containsKey("areaId") || body.containsKey("area"))
            appendAssignment(sql, args, "id_area_fk", areaId(body.get("areaId"), body.get("area"), userId));
        if (body.containsKey("goalId")) appendAssignment(sql, args, "id_meta_fk", goalId(body.get("goalId"), userId));
        if (body.containsKey("spent")) {
            int spent = parseIntStrict(body.get("spent"), -1);
            if (spent < 0 || spent > 525600) return error("O tempo realizado é inválido.", "spent");
            appendAssignment(sql, args, "tempo_gasto", spent);
        }
        if (body.containsKey("status")) {
            appendAssignment(sql, args, "statu", body.get("status"));
            appendAssignment(sql, args, "data_conclusao", "Concluída".equals(body.get("status")) ? utcNow() : null);
            if ("Em andamento".equals(body.get("status")))
                appendCoalesceAssignment(sql, args, "iniciada_em", utcNow());
        }

        Object previousDate = db.queryForObject("SELECT data_limite FROM dbo.tarefa WHERE id_tarefa_pk=? AND id_usuario_fk=?",
                Object.class, taskId, userId);
        Object nextDate = body.containsKey("date") ? dateOrNull(body.get("date")) : previousDate;
        boolean rescheduled = body.containsKey("date") && previousDate != null && !Objects.equals(String.valueOf(previousDate), String.valueOf(nextDate));
        if (rescheduled) appendRawAssignment(sql, args, "adiamentos", "adiamentos + 1");
        if (!args.isEmpty()) {
            if ("Concluída".equals(body.get("status"))) closeActiveTimer(taskId, userId);
            sql.setLength(sql.length() - 2);
            sql.append(" WHERE id_tarefa_pk=? AND id_usuario_fk=?");
            args.add(taskId);
            args.add(userId);
            db.update(sql.toString(), args.toArray());
        }
        if (rescheduled) {
            String reason = text(body, "reason").trim();
            String note = text(body, "note").trim();
            recordTaskEvent(taskId, userId, "reagendada", "Prazo da tarefa alterado.",
                    reason.isEmpty() ? null : reason, note.isEmpty() ? null : note);
        }
        if (body.containsKey("status")) recordTaskEvent(taskId, userId, "status", "Status alterado para " + text(body, "status") + ".");
        return ResponseEntity.ok(map("task", taskForUser(taskId, userId, userZone(req))));
    }

    @DeleteMapping("/tasks/{taskId}")
    public ResponseEntity<Void> deleteTask(@PathVariable long taskId, HttpServletRequest req) {
        db.update("DELETE FROM dbo.tarefa WHERE id_tarefa_pk=? AND id_usuario_fk=?", taskId, id(req));
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/tasks/{taskId}/timer/start")
    @Transactional
    public ResponseEntity<?> startTaskTimer(@PathVariable long taskId, HttpServletRequest req) {
        long userId = id(req);
        if (!ownsTask(taskId, userId)) return ResponseEntity.notFound().build();
        if ("Concluída".equals(db.queryForObject("SELECT statu FROM dbo.tarefa WHERE id_tarefa_pk=?", String.class, taskId)))
            return error("Reabra a tarefa antes de iniciar o cronômetro.", "status");
        if (db.queryForObject("SELECT COUNT(*) FROM dbo.sessao_tarefa WHERE id_tarefa_fk=? AND id_usuario_fk=? AND finalizada_em IS NULL",
                Integer.class, taskId, userId) > 0)
            return ResponseEntity.status(HttpStatus.CONFLICT).body(map("message", "O cronômetro desta tarefa já está em execução."));
        LocalDateTime startedAt = utcNow();
        db.update("INSERT INTO dbo.sessao_tarefa(id_tarefa_fk,id_usuario_fk,iniciada_em) VALUES(?,?,?)", taskId, userId, startedAt);
        db.update("UPDATE dbo.tarefa SET statu=N'Em andamento', iniciada_em=COALESCE(iniciada_em,?) WHERE id_tarefa_pk=? AND id_usuario_fk=?",
                startedAt, taskId, userId);
        recordTaskEvent(taskId, userId, "cronometro_iniciado", "Cronômetro iniciado.");
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/tasks/{taskId}/timer/pause")
    @Transactional
    public ResponseEntity<?> pauseTaskTimer(@PathVariable long taskId, HttpServletRequest req) {
        long userId = id(req);
        if (!ownsTask(taskId, userId)) return ResponseEntity.notFound().build();
        int closed = finishActiveSessions(taskId, userId);
        if (closed == 0) return ResponseEntity.status(HttpStatus.CONFLICT).body(map("message", "Não há cronômetro em execução para esta tarefa."));
        updateTaskSpentMinutes(taskId, userId);
        db.update("UPDATE dbo.tarefa SET statu=N'Pausada' WHERE id_tarefa_pk=? AND id_usuario_fk=? AND statu<>N'Concluída'", taskId, userId);
        recordTaskEvent(taskId, userId, "cronometro_pausado", "Cronômetro pausado.");
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/tasks/{taskId}/subtasks")
    public ResponseEntity<?> addSubtask(@PathVariable long taskId, @RequestBody Map<String,Object> body, HttpServletRequest req) {
        long userId = id(req);
        if (!ownsTask(taskId, userId)) return ResponseEntity.notFound().build();
        String title = text(body, "title").trim();
        if (title.isEmpty() || title.length() > 255) return error("Informe um título de etapa válido.", "title");
        Long subtaskId = insertId("INSERT INTO dbo.subtarefa(id_tarefa_fk,titulo) VALUES(?,?)", taskId, title);
        recordTaskEvent(taskId, userId, "subtarefa", "Etapa adicionada: " + title + ".");
        return ResponseEntity.status(HttpStatus.CREATED).body(map("subtask", map("id", subtaskId, "title", title, "done", false)));
    }

    @PatchMapping("/tasks/{taskId}/subtasks/{subtaskId}")
    @Transactional
    public ResponseEntity<?> updateSubtask(@PathVariable long taskId, @PathVariable long subtaskId,
            @RequestBody Map<String,Object> body, HttpServletRequest req) {
        long userId = id(req);
        if (!ownsTask(taskId, userId)) return ResponseEntity.notFound().build();
        if (db.queryForObject("SELECT COUNT(*) FROM dbo.subtarefa WHERE id_subtarefa_pk=? AND id_tarefa_fk=?",
                Integer.class, subtaskId, taskId) == 0) return ResponseEntity.notFound().build();
        if (body.containsKey("title")) {
            String title = text(body, "title").trim();
            if (title.isEmpty() || title.length() > 255) return error("Informe um título de etapa válido.", "title");
            db.update("UPDATE dbo.subtarefa SET titulo=? WHERE id_subtarefa_pk=? AND id_tarefa_fk=?", title, subtaskId, taskId);
        }
        if (body.containsKey("done")) {
            if (!(body.get("done") instanceof Boolean)) return error("Informe um estado válido para a etapa.", "done");
            boolean done = Boolean.TRUE.equals(body.get("done"));
            db.update("UPDATE dbo.subtarefa SET statu=?, concluida_em=? WHERE id_subtarefa_pk=? AND id_tarefa_fk=?",
                    done ? "Concluída" : "Não iniciada", done ? utcNow() : null, subtaskId, taskId);
            if (done && db.queryForObject("SELECT COUNT(*) FROM dbo.subtarefa WHERE id_tarefa_fk=? AND statu<>N'Concluída'", Integer.class, taskId) == 0
                    && db.queryForObject("SELECT COUNT(*) FROM dbo.subtarefa WHERE id_tarefa_fk=?", Integer.class, taskId) > 0) {
                closeActiveTimer(taskId, userId);
                db.update("UPDATE dbo.tarefa SET statu=N'Concluída',data_conclusao=? WHERE id_tarefa_pk=? AND id_usuario_fk=?",
                        utcNow(), taskId, userId);
            } else if (!done) {
                db.update("UPDATE dbo.tarefa SET statu=N'Em andamento',data_conclusao=NULL WHERE id_tarefa_pk=? AND id_usuario_fk=? AND statu=N'Concluída'",
                        taskId, userId);
            }
        }
        recordTaskEvent(taskId, userId, "subtarefa", "Etapa atualizada.");
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/tasks/{taskId}/subtasks/{subtaskId}")
    public ResponseEntity<Void> deleteSubtask(@PathVariable long taskId, @PathVariable long subtaskId, HttpServletRequest req) {
        long userId = id(req);
        if (!ownsTask(taskId, userId)) return ResponseEntity.notFound().build();
        db.update("DELETE FROM dbo.subtarefa WHERE id_subtarefa_pk=? AND id_tarefa_fk=?", subtaskId, taskId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/tasks/{taskId}/history")
    public Map<String,Object> taskHistory(@PathVariable long taskId, HttpServletRequest req) {
        long userId = id(req);
        if (!ownsTask(taskId, userId)) throw new NoSuchElementException();
        return map("events", db.queryForList(
                "SELECT tipo type,resumo summary,motivo reason,observacao note,criado_em createdAt " +
                "FROM dbo.evento_tarefa WHERE id_tarefa_fk=? AND id_usuario_fk=? ORDER BY criado_em DESC",
                taskId, userId),
                "sessions", db.queryForList(
                "SELECT iniciada_em startedAt,finalizada_em finishedAt,duracao_segundos durationSeconds " +
                "FROM dbo.sessao_tarefa WHERE id_tarefa_fk=? AND id_usuario_fk=? ORDER BY iniciada_em DESC",
                taskId, userId));
    }

    private String createSession(long id) {
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        LocalDateTime now = utcNow();
        db.update("DELETE FROM dbo.sessao_usuario WHERE expira_em<=?", now);
        db.update("INSERT INTO dbo.sessao_usuario(token_hash,id_usuario_fk,expira_em) VALUES(?,?,?)",
                AuthInterceptor.sha256(token), id, now.plusDays(30));
        return token;
    }
    private long id(HttpServletRequest r){ return ((Number)((Map<?,?>)r.getAttribute("user")).get("id")).longValue(); }
    private Map<String,Object> user(long id,String name,String email){return map("id",id,"name",name,"email",email);}
    private Map<String,Object> userProfile(long userId) {
        return db.queryForMap("SELECT id_usuario id,nome name,email,curso course,bio,fuso_horario timeZone,idioma language FROM dbo.usuario WHERE id_usuario=?", userId);
    }
    private void ensureDefaultAreas(long userId) {
        String[][] defaults = {
            {"Trabalho", "bg-primary"}, {"Estudos", "bg-highlight"}, {"Família", "bg-warning"},
            {"Saúde", "bg-success"}, {"Pessoal", "bg-info"}, {"Relacionamento", "bg-danger"}
        };
        for (String[] area : defaults) {
            db.update("INSERT INTO dbo.area_da_vida(id_usuario_fk,nome,cor,predefinida) " +
                    "SELECT ?,?,?,1 WHERE NOT EXISTS (SELECT 1 FROM dbo.area_da_vida WHERE id_usuario_fk=? AND nome=?)",
                    userId, area[0], area[1], userId, area[0]);
        }
    }

private long insertId(String sql, Object... parameters) {
        KeyHolder keyHolder = new GeneratedKeyHolder();
        db.update(connection -> {
            PreparedStatement statement = connection.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS);
            for (int index = 0; index < parameters.length; index++)
                statement.setObject(index + 1, parameters[index]);
            return statement;
        }, keyHolder);
        Map<String,Object> generatedKeys = keyHolder.getKeys();
        Object key = generatedKeys == null ? null : generatedKeys.entrySet().stream()
                .filter(entry -> {
                    String k = entry.getKey().toLowerCase(Locale.ROOT);
                    return k.startsWith("id_") || k.equals("generated_keys");
                })
                .map(Map.Entry::getValue)
                .findFirst()
                .orElseGet(() -> generatedKeys.values().stream()
                        .filter(Number.class::isInstance)
                        .findFirst()
                        .orElse(null));
        if (!(key instanceof Number generatedId))
            throw new IllegalStateException("The database did not return the inserted record ID.");
        return generatedId.longValue();
    }
    private Long createRecurrence(Object rawRule, long userId, java.sql.Date startDate) {
        if (rawRule == null) return null;
        if (!(rawRule instanceof Map<?,?> rule))
            throw new IllegalArgumentException("A recorrência informada é inválida.");
        if (startDate == null) throw new IllegalArgumentException("Defina uma data inicial para a recorrência.");
        String frequency = String.valueOf(rule.get("frequency"));
        if (!Set.of("diaria", "semanal", "mensal").contains(frequency))
            throw new IllegalArgumentException("Escolha uma frequência de recorrência válida.");
        int interval = parseIntStrict(rule.get("interval"), 1);
        if (interval < 1 || interval > 12)
            throw new IllegalArgumentException("O intervalo da recorrência deve estar entre 1 e 12.");
        java.sql.Date endDate = dateOrNull(rule.get("endDate"));
        if (endDate == null || endDate.before(startDate))
            throw new IllegalArgumentException("Defina uma data final igual ou posterior à data inicial.");
        if (ChronoUnit.DAYS.between(startDate.toLocalDate(), endDate.toLocalDate()) > 365)
            throw new IllegalArgumentException("A recorrência pode ser programada por até um ano.");

        List<Integer> weekDays = new ArrayList<>();
        Object rawDays = rule.get("weekDays");
        if (rawDays instanceof List<?> days) {
            for (Object day : days) {
                int value = parseIntStrict(day, -1);
                if (value < 1 || value > 7) throw new IllegalArgumentException("Os dias da semana são inválidos.");
                if (!weekDays.contains(value)) weekDays.add(value);
            }
        }
        if ("semanal".equals(frequency) && weekDays.isEmpty())
            weekDays.add(startDate.toLocalDate().getDayOfWeek().getValue());
        if (!"semanal".equals(frequency) && !weekDays.isEmpty())
            throw new IllegalArgumentException("Os dias da semana só podem ser definidos em recorrências semanais.");
        try {
            String daysJson = json.writeValueAsString(weekDays);
            return insertId("INSERT INTO dbo.recorrencia_tarefa(id_usuario_fk,frequencia,intervalo,dias_semana_json,data_fim) VALUES(?,?,?,?,?)",
                    userId, frequency, interval, daysJson, endDate);
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Não foi possível salvar a recorrência.", ex);
        }
    }

    private List<LocalDate> recurrenceDates(LocalDate startDate, Map<?,?> rule) {
        LocalDate endDate = dateOrNull(rule.get("endDate")).toLocalDate();
        String frequency = String.valueOf(rule.get("frequency"));
        int interval = parseIntStrict(rule.get("interval"), 1);
        List<Integer> weekDays = new ArrayList<>();
        Object rawDays = rule.get("weekDays");
        if (rawDays instanceof List<?> days) {
            for (Object day : days) weekDays.add(parseIntStrict(day, -1));
        }
        if (weekDays.isEmpty()) weekDays.add(startDate.getDayOfWeek().getValue());

        List<LocalDate> dates = new ArrayList<>();
        LocalDate current = startDate;
        while (!current.isAfter(endDate)) {
            long daysFromStart = ChronoUnit.DAYS.between(startDate, current);
            boolean include = current.equals(startDate);
            if ("diaria".equals(frequency)) include |= daysFromStart % interval == 0;
            if ("semanal".equals(frequency)) {
                long weeksFromStart = ChronoUnit.WEEKS.between(
                        startDate.with(java.time.DayOfWeek.MONDAY),
                        current.with(java.time.DayOfWeek.MONDAY));
                include |= weeksFromStart % interval == 0 && weekDays.contains(current.getDayOfWeek().getValue());
            }
            if ("mensal".equals(frequency)) {
                long monthsFromStart = ChronoUnit.MONTHS.between(
                        java.time.YearMonth.from(startDate), java.time.YearMonth.from(current));
                int dayOfMonth = Math.min(startDate.getDayOfMonth(), current.lengthOfMonth());
                include |= monthsFromStart % interval == 0 && current.getDayOfMonth() == dayOfMonth;
            }
            if (include) dates.add(current);
            current = current.plusDays(1);
        }
        return dates;
    }

    private long insertTaskRecord(Map<String,Object> body, long userId, Long areaId, Long goalId, String title,
            String status, int duration, java.sql.Date date, Long recurrenceId) {
        return insertId(
                "INSERT INTO dbo.tarefa(id_usuario_fk,id_area_fk,id_meta_fk,titulo,descricao,statu,data_limite,horario_inicio,horario_limite,prioridade,criticidade,complexidade,duracao_estimada,importante,recorrencia_id) " +
                "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                userId, areaId, goalId, title, nullable(body.get("description")), status, date,
                timeOrNull(body.get("startTime")), timeOrNull(body.get("dueTime")),
                valueOr(body, "priority", "Média"), valueOr(body, "criticality", "Média"),
                valueOr(body, "complexity", "Média"), String.valueOf(duration),
                Boolean.TRUE.equals(body.get("important")), recurrenceId);
    }

    private Long areaId(Object rawId, Object rawName, long userId) {
        if (rawId instanceof Number || (rawId != null && !String.valueOf(rawId).trim().isEmpty())) {
            long areaId;
            try { areaId = Long.parseLong(String.valueOf(rawId)); }
            catch (NumberFormatException ex) { throw new IllegalArgumentException("A área informada é inválida."); }
            if (db.queryForObject("SELECT COUNT(*) FROM dbo.area_da_vida WHERE id_area_pk=? AND id_usuario_fk=?",
                    Integer.class, areaId, userId) == 0) throw new IllegalArgumentException("A área selecionada não existe.");
            return areaId;
        }
        String name = String.valueOf(rawName == null ? "" : rawName).trim();
        if (name.isEmpty()) return null;
        List<Long> ids = db.query("SELECT id_area_pk FROM dbo.area_da_vida WHERE id_usuario_fk=? AND nome=?",
                (rs, row) -> rs.getLong(1), userId, name);
        if (ids.isEmpty()) throw new IllegalArgumentException("A área selecionada não existe.");
        return ids.get(0);
    }

    private Long goalId(Object rawId, long userId) {
        if (rawId == null || String.valueOf(rawId).trim().isEmpty()) return null;
        long goalId;
        try { goalId = Long.parseLong(String.valueOf(rawId)); }
        catch (NumberFormatException ex) { throw new IllegalArgumentException("A meta informada é inválida."); }
        if (db.queryForObject("SELECT COUNT(*) FROM dbo.meta WHERE id_meta_pk=? AND id_usuario_fk=?",
                Integer.class, goalId, userId) == 0) throw new IllegalArgumentException("A meta selecionada não existe.");
        return goalId;
    }

    private Map<String,Object> taskForUser(long taskId, long userId, ZoneId zone) {
        Map<String,Object> task = db.queryForMap(
                "SELECT t.id_tarefa_pk id,t.titulo title,COALESCE(t.descricao,'') description," +
                "COALESCE(CAST(t.data_limite AS varchar(10)),'') date,COALESCE(CAST(t.horario_inicio AS varchar(5)),'') startTime," +
                "CAST(t.horario_limite AS varchar(5)) dueTime,t.duracao_estimada duration,t.prioridade priority," +
                "t.complexidade complexity,t.criticidade criticality,t.statu status,t.importante important," +
                "t.adiamentos postponed,t.tempo_gasto spent,t.id_area_fk areaId,t.id_meta_fk goalId,t.recorrencia_id recurrenceId,t.data_conclusao completedAt," +
                "t.iniciada_em startedAt,COALESCE(a.nome,'') area,COALESCE(m.titulo,'') goal," +
                "COALESCE((SELECT SUM(s.duracao_segundos) FROM dbo.sessao_tarefa s " +
                "WHERE s.id_tarefa_fk=t.id_tarefa_pk AND s.id_usuario_fk=t.id_usuario_fk),0) spentSeconds," +
                "(SELECT MAX(s.iniciada_em) FROM dbo.sessao_tarefa s WHERE s.id_tarefa_fk=t.id_tarefa_pk " +
                "AND s.id_usuario_fk=t.id_usuario_fk AND s.finalizada_em IS NULL) timerStartedAt " +
                "FROM dbo.tarefa t LEFT JOIN dbo.area_da_vida a ON a.id_area_pk=t.id_area_fk " +
                "LEFT JOIN dbo.meta m ON m.id_meta_pk=t.id_meta_fk WHERE t.id_tarefa_pk=? AND t.id_usuario_fk=?",
                taskId, userId);
        int duration = parseInt(task.get("duration"), 30);
        int spentSeconds = Math.max(0, parseInt(task.get("spentSeconds"), 0));
        task.put("duration", duration);
        task.put("spentSeconds", spentSeconds);
        task.put("spent", Math.max(parseInt(task.get("spent"), 0), spentSeconds / 60));
        task.put("time", duration + "min");
        Object timerStartedAt = task.get("timerStartedAt");
        if (timerStartedAt instanceof java.sql.Timestamp timestamp)
            task.put("timerStartedAt", timestamp.toLocalDateTime().toString() + "Z");
        else if (timerStartedAt instanceof LocalDateTime timestamp)
            task.put("timerStartedAt", timestamp.toString() + "Z");
        task.put("done", "Concluída".equals(task.get("status")));
        String rawDate = String.valueOf(task.getOrDefault("date", ""));
        boolean overdue = false;
        long overdueDays = 0;
        if (!"null".equals(rawDate) && !rawDate.isBlank() && !Boolean.TRUE.equals(task.get("done"))) {
            LocalDate dueDate = LocalDate.parse(rawDate);
            LocalDate today = LocalDate.now(zone);
            overdue = dueDate.isBefore(today);
            String dueTime = String.valueOf(task.getOrDefault("dueTime", ""));
            if (dueDate.isEqual(today) && !dueTime.isBlank() && !"null".equals(dueTime))
                overdue = java.time.LocalTime.parse(dueTime).isBefore(java.time.LocalTime.now(zone));
            if (overdue) overdueDays = Math.max(0, java.time.temporal.ChronoUnit.DAYS.between(dueDate, today));
        }
        task.put("overdue", overdue);
        task.put("overdueDays", overdueDays);
        List<Map<String,Object>> subtasks = db.queryForList(
                "SELECT id_subtarefa_pk id,titulo title,statu status," +
                "concluida_em completedAt FROM dbo.subtarefa WHERE id_tarefa_fk=? ORDER BY id_subtarefa_pk", taskId);
        for (Map<String,Object> subtask : subtasks)
            subtask.put("done", "Concluída".equals(subtask.get("status")));
        task.put("subtasks", subtasks);
        return task;
    }

    private boolean ownsTask(long taskId, long userId) {
        return db.queryForObject("SELECT COUNT(*) FROM dbo.tarefa WHERE id_tarefa_pk=? AND id_usuario_fk=?",
                Integer.class, taskId, userId) > 0;
    }

    private void closeActiveTimer(long taskId, long userId) {
        int closed = finishActiveSessions(taskId, userId);
        if (closed > 0) updateTaskSpentMinutes(taskId, userId);
    }

    private int finishActiveSessions(long taskId, long userId) {
        List<Map<String,Object>> activeSessions = db.queryForList(
                "SELECT id_sessao, iniciada_em FROM dbo.sessao_tarefa " +
                "WHERE id_tarefa_fk=? AND id_usuario_fk=? AND finalizada_em IS NULL", taskId, userId);
        LocalDateTime finishedAt = utcNow();
        int closed = 0;
        for (Map<String,Object> session : activeSessions) {
            Object rawStartedAt = session.get("iniciada_em");
            LocalDateTime startedAt = rawStartedAt instanceof java.sql.Timestamp timestamp
                    ? timestamp.toLocalDateTime() : (LocalDateTime) rawStartedAt;
            int seconds = (int) Math.max(0, ChronoUnit.SECONDS.between(startedAt, finishedAt));
            closed += db.update("UPDATE dbo.sessao_tarefa SET duracao_segundos=duracao_segundos+?, finalizada_em=? " +
                    "WHERE id_sessao=? AND id_usuario_fk=? AND finalizada_em IS NULL",
                    seconds, finishedAt, session.get("id_sessao"), userId);
        }
        return closed;
    }

    private void updateTaskSpentMinutes(long taskId, long userId) {
        Integer totalSeconds = db.queryForObject("SELECT COALESCE(SUM(duracao_segundos),0) FROM dbo.sessao_tarefa " +
                "WHERE id_tarefa_fk=? AND id_usuario_fk=?", Integer.class, taskId, userId);
        db.update("UPDATE dbo.tarefa SET tempo_gasto=? WHERE id_tarefa_pk=? AND id_usuario_fk=?",
                totalSeconds / 60, taskId, userId);
    }

    private void recordTaskEvent(long taskId, long userId, String type, String summary) {
        recordTaskEvent(taskId, userId, type, summary, null, null);
    }

    private void recordTaskEvent(long taskId, long userId, String type, String summary, String reason, String note) {
        db.update("INSERT INTO dbo.evento_tarefa(id_tarefa_fk,id_usuario_fk,tipo,resumo,motivo,observacao) VALUES(?,?,?,?,?,?)",
                taskId, userId, type, summary, reason, note);
    }

    private static ZoneId userZone(HttpServletRequest req) {
        Object raw = ((Map<?,?>) req.getAttribute("user")).get("timeZone");
        return ZoneId.of(raw == null ? "America/Sao_Paulo" : String.valueOf(raw));
    }

    private static boolean validTaskStatus(String status) {
        return Set.of("Não iniciada", "Em andamento", "Pausada", "Concluída", "Caixa de entrada").contains(status);
    }

    private static void appendUpdate(StringBuilder sql, List<Object> args, Map<String,Object> body,
            String key, String column, boolean required) {
        if (!body.containsKey(key)) return;
        Object value = nullable(body.get(key));
        if (required && value == null) throw new IllegalArgumentException("O campo " + key + " é obrigatório.");
        appendAssignment(sql, args, column, value);
    }

    private static void appendAssignment(StringBuilder sql, List<Object> args, String column, Object value) {
        sql.append(column).append("=?, ");
        args.add(value);
    }

    private static void appendRawAssignment(StringBuilder sql, List<Object> args, String column, String expression) {
        sql.append(column).append('=').append(expression).append(", ");
    }

    private static void appendCoalesceAssignment(StringBuilder sql, List<Object> args, String column, Object value) {
        sql.append(column).append("=COALESCE(").append(column).append(",?), ");
        args.add(value);
    }

    private static LocalDateTime utcNow() {
        return LocalDateTime.now(ZoneOffset.UTC).truncatedTo(ChronoUnit.SECONDS);
    }

    private static Object nullable(Object value) {
        if (value == null || String.valueOf(value).trim().isEmpty()) return null;
        return value;
    }
    private static String valueOr(Map<String,Object> body, String key, String fallback) {
        String value = text(body, key).trim();
        return value.isEmpty() ? fallback : value;
    }
    private static java.sql.Date dateOrNull(Object value) {
        String date = String.valueOf(value == null ? "" : value).trim();
        if (date.isEmpty() || "sem data".equalsIgnoreCase(date)) return null;
        return java.sql.Date.valueOf(date);
    }
    private static java.sql.Time timeOrNull(Object value) {
        String time = String.valueOf(value == null ? "" : value).trim();
        if (time.isEmpty()) return null;
        if (time.matches("^\\d{2}:\\d{2}$")) time += ":00";
        return java.sql.Time.valueOf(time);
    }
    private Map<String,Object> readJsonObject(Object value) {
        try {
            Map<String,Object> parsed = json.readValue(String.valueOf(value), JSON_OBJECT);
            if (parsed == null) throw new IllegalStateException("Stored preferences must be a JSON object.");
            return parsed;
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Stored preferences contain invalid JSON.", ex);
        }
    }
    private String writeJson(Map<?,?> value) {
        try { return json.writeValueAsString(value); }
        catch (JsonProcessingException ex) { throw new IllegalStateException("Unable to serialize user preferences.", ex); }
    }
    private static String text(Map<String, Object> m,String k){Object v=m.get(k);return v==null?"":String.valueOf(v);}
    private static int parseInt(Object v,int d){try{return Integer.parseInt(String.valueOf(v));}catch(Exception e){return d;}}
    private static int parseIntStrict(Object value, int fallback) {
        if (value == null) return fallback;
        try { return Integer.parseInt(String.valueOf(value)); }
        catch (NumberFormatException ex) { return -1; }
    }
    private static Map<String,Object> map(Object... values){Map<String,Object> m=new LinkedHashMap<>();for(int i=0;i<values.length;i+=2)m.put(String.valueOf(values[i]),values[i+1]);return m;}
    private static ResponseEntity<Map<String,Object>> error(String message,String field){return ResponseEntity.badRequest().body(map("message",message,"field",field));}
}
