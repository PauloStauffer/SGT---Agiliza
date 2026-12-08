ALTER TABLE dbo.tarefa
    ADD CONSTRAINT FK_Tarefa_Recorrencia FOREIGN KEY (recorrencia_id)
        REFERENCES dbo.recorrencia_tarefa(id_recorrencia);

UPDATE dbo.area_da_vida
SET predefinida = 1
WHERE nome IN (N'Trabalho', N'Estudos', N'Família', N'Saúde', N'Pessoal', N'Relacionamento');

INSERT INTO dbo.area_da_vida(id_usuario_fk, nome, cor, predefinida)
SELECT u.id_usuario, N'Trabalho', N'bg-primary', 1
FROM dbo.usuario u
WHERE NOT EXISTS (SELECT 1 FROM dbo.area_da_vida a WHERE a.id_usuario_fk = u.id_usuario AND a.nome = N'Trabalho');

INSERT INTO dbo.area_da_vida(id_usuario_fk, nome, cor, predefinida)
SELECT u.id_usuario, N'Estudos', N'bg-highlight', 1
FROM dbo.usuario u
WHERE NOT EXISTS (SELECT 1 FROM dbo.area_da_vida a WHERE a.id_usuario_fk = u.id_usuario AND a.nome = N'Estudos');

INSERT INTO dbo.area_da_vida(id_usuario_fk, nome, cor, predefinida)
SELECT u.id_usuario, N'Família', N'bg-warning', 1
FROM dbo.usuario u
WHERE NOT EXISTS (SELECT 1 FROM dbo.area_da_vida a WHERE a.id_usuario_fk = u.id_usuario AND a.nome = N'Família');

INSERT INTO dbo.area_da_vida(id_usuario_fk, nome, cor, predefinida)
SELECT u.id_usuario, N'Saúde', N'bg-success', 1
FROM dbo.usuario u
WHERE NOT EXISTS (SELECT 1 FROM dbo.area_da_vida a WHERE a.id_usuario_fk = u.id_usuario AND a.nome = N'Saúde');

INSERT INTO dbo.area_da_vida(id_usuario_fk, nome, cor, predefinida)
SELECT u.id_usuario, N'Pessoal', N'bg-info', 1
FROM dbo.usuario u
WHERE NOT EXISTS (SELECT 1 FROM dbo.area_da_vida a WHERE a.id_usuario_fk = u.id_usuario AND a.nome = N'Pessoal');

INSERT INTO dbo.area_da_vida(id_usuario_fk, nome, cor, predefinida)
SELECT u.id_usuario, N'Relacionamento', N'bg-danger', 1
FROM dbo.usuario u
WHERE NOT EXISTS (SELECT 1 FROM dbo.area_da_vida a WHERE a.id_usuario_fk = u.id_usuario AND a.nome = N'Relacionamento');

