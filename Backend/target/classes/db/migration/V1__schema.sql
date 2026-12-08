CREATE TABLE dbo.usuario (
    id_usuario INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    nome NVARCHAR(255) NOT NULL,
    email NVARCHAR(255) NOT NULL,
    senha NVARCHAR(255) NOT NULL,
    curso NVARCHAR(255) NULL,
    bio NVARCHAR(MAX) NULL,
    fuso_horario NVARCHAR(100) NOT NULL DEFAULT N'America/Sao_Paulo',
    idioma NVARCHAR(10) NOT NULL DEFAULT N'pt-BR',
    CONSTRAINT UQ_usuario_email UNIQUE (email)
);

CREATE TABLE dbo.area_da_vida (
    id_area_pk INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    id_usuario_fk INT NOT NULL,
    nome NVARCHAR(255) NOT NULL,
    cor NVARCHAR(30) NULL,
    CONSTRAINT FK_Area_Usuario FOREIGN KEY (id_usuario_fk) REFERENCES dbo.usuario(id_usuario)
);

CREATE TABLE dbo.meta (
    id_meta_pk INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    id_usuario_fk INT NOT NULL,
    id_area_fk INT NULL,
    titulo NVARCHAR(255) NOT NULL,
    data_alvo DATE NULL,
    criada_em DATETIME2 NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT FK_Meta_Usuario FOREIGN KEY (id_usuario_fk) REFERENCES dbo.usuario(id_usuario),
    CONSTRAINT FK_Meta_Area FOREIGN KEY (id_area_fk) REFERENCES dbo.area_da_vida(id_area_pk)
);

CREATE TABLE dbo.tarefa (
    id_tarefa_pk INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    id_usuario_fk INT NOT NULL,
    id_area_fk INT NULL,
    id_meta_fk INT NULL,
    titulo NVARCHAR(255) NOT NULL,
    descricao NVARCHAR(MAX) NULL,
    statu NVARCHAR(50) NOT NULL DEFAULT N'Não iniciada',
    data_limite DATE NULL,
    horario_inicio TIME NULL,
    prioridade NVARCHAR(50) NULL,
    criticidade NVARCHAR(50) NULL,
    complexidade NVARCHAR(50) NULL,
    duracao_estimada NVARCHAR(50) NULL,
    importante BIT NOT NULL DEFAULT 0,
    adiamentos INT NOT NULL DEFAULT 0,
    tempo_gasto INT NOT NULL DEFAULT 0,
    data_conclusao DATETIME2 NULL,
    data_criacao DATETIME2 NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT FK_Tarefa_Usuario FOREIGN KEY (id_usuario_fk) REFERENCES dbo.usuario(id_usuario),
    CONSTRAINT FK_Tarefa_Area FOREIGN KEY (id_area_fk) REFERENCES dbo.area_da_vida(id_area_pk),
    CONSTRAINT FK_Tarefa_Meta FOREIGN KEY (id_meta_fk) REFERENCES dbo.meta(id_meta_pk)
);

CREATE TABLE dbo.subtarefa (
    id_subtarefa_pk INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    id_tarefa_fk INT NOT NULL,
    titulo NVARCHAR(255) NOT NULL,
    statu NVARCHAR(50) NOT NULL DEFAULT N'Não iniciada',
    CONSTRAINT FK_Subtarefa_Tarefa FOREIGN KEY (id_tarefa_fk)
        REFERENCES dbo.tarefa(id_tarefa_pk) ON DELETE CASCADE
);

CREATE TABLE dbo.compromisso (
    id_compromisso_pk INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    id_usuario_fk INT NOT NULL,
    id_area_fk INT NULL,
    titulo NVARCHAR(255) NOT NULL,
    descricao NVARCHAR(MAX) NULL,
    data DATE NOT NULL,
    horario_inicio TIME NOT NULL,
    horario_fim TIME NULL,
    CONSTRAINT FK_Compromisso_Usuario FOREIGN KEY (id_usuario_fk) REFERENCES dbo.usuario(id_usuario),
    CONSTRAINT FK_Compromisso_Area FOREIGN KEY (id_area_fk) REFERENCES dbo.area_da_vida(id_area_pk)
);

CREATE TABLE dbo.preferencia_usuario (
    id_usuario_fk INT NOT NULL PRIMARY KEY,
    preferencias_json NVARCHAR(MAX) NOT NULL DEFAULT N'{}',
    disponibilidade_json NVARCHAR(MAX) NOT NULL DEFAULT N'{}',
    perfil_rotina NVARCHAR(50) NOT NULL DEFAULT N'ambos',
    CONSTRAINT FK_Preferencia_Usuario FOREIGN KEY (id_usuario_fk)
        REFERENCES dbo.usuario(id_usuario) ON DELETE CASCADE
);

CREATE TABLE dbo.sessao_usuario (
    token_hash CHAR(64) NOT NULL PRIMARY KEY,
    id_usuario_fk INT NOT NULL,
    expira_em DATETIME2 NOT NULL,
    criada_em DATETIME2 NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT FK_Sessao_Usuario FOREIGN KEY (id_usuario_fk)
        REFERENCES dbo.usuario(id_usuario) ON DELETE CASCADE
);

CREATE INDEX IX_sessao_usuario_expira_em ON dbo.sessao_usuario(expira_em);
