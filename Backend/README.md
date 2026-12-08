# Agiliza Backend

Spring Boot REST API for the Agiliza frontend. The supported application contract is the authenticated **`/api` API**, implemented with JDBC against Microsoft SQL Server. The frontend calls this API through its `/api` proxy.

## Database

The application uses SQL Server configured through `DB_SERVER`, `DB_PORT`, `DB_NAME`, `DB_USER`, and `DB_PASSWORD`. `CREATE DATABASE.txt` bootstraps the database; the authoritative schema and incremental updates are the Flyway migrations in `src/main/resources/db/migration`.

Flyway applies pending migrations at startup. An empty database receives the full schema. A non-empty database created with the former Agiliza SQL script is baselined at version 1, then receives later migrations. Back up existing data before deploying schema changes.

## Persistence models and local-only API

- The official `/api/**` endpoints use JDBC and the singular SQL Server tables in the Flyway schema (`dbo.usuario`, `dbo.tarefa`, and related tables).
- Older root routes (`/tarefas`, `/usuarios`, `/auth`, `/compromissos`, `/areas`, `/entrada`, `/metas`) are a separate demo API using JPA entities and plural/independent tables. These routes do not implement production authentication or user authorization.
- The legacy controllers, services, and JPA repositories are available only with the explicit Spring `local` profile. Its JPA tables live in the separate `legacy` schema (provisioned by Flyway migration V3), while the official JDBC API remains in `dbo`. Hibernate updates only the local demo schema. The profile is not active by default. Do not expose it outside local development.

To opt into legacy routes locally, run:

```bash
mvn spring-boot:run -Dspring-boot.run.profiles=local
```

Normal startup leaves the legacy routes disabled:

```bash
mvn spring-boot:run
```

The root `start-dev.ps1` development launcher explicitly uses the `local` profile for compatibility with local demo routes.

## Requirements and tests

- JDK 25+
- Maven 3.9+
- SQL Server for normal application startup

Run the backend tests with:

```bash
mvn test
```

The suite uses H2 in SQL Server compatibility mode to test Flyway clean creation and migration updates, and tests legacy endpoints under the local-only profile.
