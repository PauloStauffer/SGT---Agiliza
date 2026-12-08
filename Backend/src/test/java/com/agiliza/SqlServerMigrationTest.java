package com.agiliza;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;

import java.sql.DriverManager;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class SqlServerMigrationTest {
  private String url() {
    return "jdbc:h2:mem:migration-" + UUID.randomUUID()
        + ";MODE=MSSQLServer;DATABASE_TO_UPPER=false;DB_CLOSE_DELAY=-1";
  }

  private Flyway flyway(String url) {
    return Flyway.configure()
        .dataSource(url, "sa", "")
        .locations("classpath:db/migration")
        .schemas("dbo")
        .defaultSchema("dbo")
        .baselineOnMigrate(true)
        .baselineVersion("1")
        .load();
  }

  @Test void cleanDatabaseIsCreatedAtTheLatestVersion() throws Exception {
    String url = url();
    Flyway flyway = flyway(url);

    assertEquals(5, flyway.migrate().migrationsExecuted);
    try (var connection = DriverManager.getConnection(url, "sa", "");
         var statement = connection.createStatement()) {
      assertTrue(statement.execute("SELECT id_usuario, fuso_horario FROM dbo.usuario"));
      assertTrue(statement.execute("SELECT id_tarefa_pk, id_meta_fk FROM dbo.tarefa"));
      assertTrue(statement.execute("SELECT preferencias_json FROM dbo.preferencia_usuario"));
      assertTrue(statement.execute("SELECT horario_limite, recorrencia_id FROM dbo.tarefa"));
      assertTrue(statement.execute("SELECT id_sessao, duracao_segundos FROM dbo.sessao_tarefa"));
      assertTrue(statement.execute("SELECT id_evento, motivo FROM dbo.evento_tarefa"));
      assertTrue(statement.execute(
          "SELECT SCHEMA_NAME FROM INFORMATION_SCHEMA.SCHEMATA WHERE SCHEMA_NAME='legacy'"));
      try (var indexes = statement.executeQuery(
          "SELECT COUNT(*) FROM INFORMATION_SCHEMA.INDEXES "
              + "WHERE UPPER(TABLE_SCHEMA)='DBO' "
              + "AND UPPER(INDEX_NAME)='IX_TAREFA_USUARIO_LIMITE'")) {
        indexes.next();
        assertEquals(1, indexes.getInt(1));
      }
    }
  }

  @Test void existingVersionOneSchemaCanBeUpdated() {
    String url = url();
    Flyway versionOne = Flyway.configure()
        .dataSource(url, "sa", "")
        .locations("classpath:db/migration")
        .schemas("dbo")
        .defaultSchema("dbo")
        .target("1")
        .load();
    assertEquals(1, versionOne.migrate().migrationsExecuted);

    assertEquals(4, flyway(url).migrate().migrationsExecuted);
    assertEquals("5", flyway(url).info().current().getVersion().getVersion());
  }

  @Test void unversionedExistingSchemaIsBaselinedAndUpdatedWithoutDataLoss() throws Exception {
    String url = url();
    Flyway versionOne = Flyway.configure()
        .dataSource(url, "sa", "")
        .locations("classpath:db/migration")
        .schemas("dbo")
        .defaultSchema("dbo")
        .target("1")
        .load();
    versionOne.migrate();

    try (var connection = DriverManager.getConnection(url, "sa", "");
         var statement = connection.createStatement()) {
      statement.executeUpdate(
          "INSERT INTO dbo.usuario(nome, email, senha) VALUES ('Existing', 'existing@example.com', 'hash')");
      statement.executeUpdate(
          "INSERT INTO dbo.area_da_vida(id_usuario_fk, nome, cor) "
              + "SELECT id_usuario, 'Estudos', 'blue' FROM dbo.usuario WHERE email='existing@example.com'");
      statement.executeUpdate(
          "INSERT INTO dbo.area_da_vida(id_usuario_fk, nome, cor) "
              + "SELECT id_usuario, 'Estudos', 'green' FROM dbo.usuario WHERE email='existing@example.com'");
      statement.execute("DROP TABLE dbo.flyway_schema_history");
    }

    assertEquals(4, flyway(url).migrate().migrationsExecuted);
    try (var connection = DriverManager.getConnection(url, "sa", "");
         var statement = connection.createStatement();
         var rows = statement.executeQuery(
             "SELECT COUNT(*) FROM dbo.usuario WHERE email='existing@example.com'")) {
      rows.next();
      assertEquals(1, rows.getInt(1));
      try (var areas = statement.executeQuery(
          "SELECT COUNT(*) FROM dbo.area_da_vida WHERE id_usuario_fk="
              + "(SELECT id_usuario FROM dbo.usuario WHERE email='existing@example.com')")) {
        areas.next();
        assertEquals(7, areas.getInt(1));
      }
      try (var duplicates = statement.executeQuery(
          "SELECT COUNT(*) FROM dbo.area_da_vida WHERE nome='Estudos' AND id_usuario_fk="
              + "(SELECT id_usuario FROM dbo.usuario WHERE email='existing@example.com')")) {
        duplicates.next();
        assertEquals(2, duplicates.getInt(1));
      }
    }
    assertEquals("5", flyway(url).info().current().getVersion().getVersion());
  }
}
