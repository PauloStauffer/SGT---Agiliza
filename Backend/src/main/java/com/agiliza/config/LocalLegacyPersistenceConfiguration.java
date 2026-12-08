package com.agiliza.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;

/**
 * The legacy repositories and Hibernate persistence unit are intentionally loaded
 * only for local demo endpoints; the default application uses JDBC and Flyway.
 */
@Configuration
@Profile("local")
@EnableJpaRepositories(basePackages = "com.agiliza.repo")
public class LocalLegacyPersistenceConfiguration {
}
