CREATE INDEX IX_tarefa_usuario_limite
    ON dbo.tarefa(id_usuario_fk, data_limite, horario_inicio);

CREATE INDEX IX_compromisso_usuario_data
    ON dbo.compromisso(id_usuario_fk, data, horario_inicio);
