ALTER TABLE dbo.area_da_vida
    ADD predefinida BIT NOT NULL DEFAULT 0;

ALTER TABLE dbo.tarefa
    ADD horario_limite TIME NULL;

ALTER TABLE dbo.tarefa
    ADD iniciada_em DATETIME2 NULL;

ALTER TABLE dbo.tarefa
    ADD recorrencia_id INT NULL;

ALTER TABLE dbo.subtarefa
    ADD concluida_em DATETIME2 NULL;

CREATE TABLE dbo.recorrencia_tarefa (
    id_recorrencia INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    id_usuario_fk INT NOT NULL,
    frequencia NVARCHAR(20) NOT NULL,
    intervalo INT NOT NULL DEFAULT 1,
    dias_semana_json NVARCHAR(100) NOT NULL DEFAULT N'[]',
    data_fim DATE NULL,
    criada_em DATETIME2 NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT FK_Recorrencia_Usuario FOREIGN KEY (id_usuario_fk)
        REFERENCES dbo.usuario(id_usuario) ON DELETE CASCADE,
    CONSTRAINT CK_Recorrencia_Frequencia CHECK (frequencia IN (N'diaria', N'semanal', N'mensal')),
    CONSTRAINT CK_Recorrencia_Intervalo CHECK (intervalo BETWEEN 1 AND 12)
);

CREATE TABLE dbo.sessao_tarefa (
    id_sessao BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    id_tarefa_fk INT NOT NULL,
    id_usuario_fk INT NOT NULL,
    iniciada_em DATETIME2 NOT NULL DEFAULT CURRENT_TIMESTAMP,
    finalizada_em DATETIME2 NULL,
    duracao_segundos INT NOT NULL DEFAULT 0,
    CONSTRAINT FK_Sessao_Tarefa FOREIGN KEY (id_tarefa_fk)
        REFERENCES dbo.tarefa(id_tarefa_pk) ON DELETE CASCADE,
    CONSTRAINT FK_Sessao_Tarefa_Usuario FOREIGN KEY (id_usuario_fk)
        REFERENCES dbo.usuario(id_usuario) ON DELETE CASCADE,
    CONSTRAINT CK_Sessao_Tarefa_Duracao CHECK (duracao_segundos >= 0)
);

CREATE INDEX IX_sessao_tarefa_ativa
    ON dbo.sessao_tarefa(id_tarefa_fk, finalizada_em);

CREATE TABLE dbo.evento_tarefa (
    id_evento BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    id_tarefa_fk INT NOT NULL,
    id_usuario_fk INT NOT NULL,
    tipo NVARCHAR(40) NOT NULL,
    resumo NVARCHAR(500) NOT NULL,
    motivo NVARCHAR(100) NULL,
    observacao NVARCHAR(1000) NULL,
    criado_em DATETIME2 NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT FK_Evento_Tarefa FOREIGN KEY (id_tarefa_fk)
        REFERENCES dbo.tarefa(id_tarefa_pk) ON DELETE CASCADE,
    CONSTRAINT FK_Evento_Tarefa_Usuario FOREIGN KEY (id_usuario_fk)
        REFERENCES dbo.usuario(id_usuario) ON DELETE CASCADE
);

CREATE INDEX IX_evento_tarefa_usuario_criado
    ON dbo.evento_tarefa(id_usuario_fk, id_tarefa_fk, criado_em);
