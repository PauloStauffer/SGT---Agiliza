# Relatório de status do Agiliza

**Data da análise:** 3 de novembro de 2026  
**Objetivo:** resumir o que está implementado, o que foi verificado e o que falta para apresentar o sistema como concluído.

## Resumo executivo

O Agiliza já tem uma interface ampla e visualmente estruturada para organizar tarefas, agenda e rotina. O backend conecta ao SQL Server e possui autenticação básica, preferências e operações iniciais de tarefas e áreas.

**Status recomendado para apresentação:** MVP em desenvolvimento, com cadastro e criação/listagem de tarefas demonstráveis por API. Ainda não deve ser apresentado como produto completo: várias telas chamam endpoints que não existem no backend, e a criação de tarefas não oferece todas as operações prometidas pela interface.

## O que já foi feito

- Interface React/TypeScript com páginas de entrada, cadastro, login, onboarding, início, perfil e configurações, além de componentes de tarefas e agenda.
- API Spring Boot com SQL Server; hash de senha com PBKDF2 e sessões bearer.
- Script de banco idempotente para as tabelas principais, disponível em [CREATE DATABASE.txt](./CREATE%20DATABASE.txt).
- Correções recentes no ambiente local: aplicação do schema ausente, endpoints `GET/PUT /api/preferences` usados no onboarding e proteção correta de `GET /api/auth/me`.
- Fluxos de API de cadastro, sessão e preferências verificados com conta descartável.
- Criação (`POST /api/tasks`) e persistência/leitura (`GET /api/tasks`) verificadas com dados isolados; a conta e a tarefa de teste foram removidas após a validação.

## Validações executadas

| Verificação | Resultado |
|---|---|
| Build de produção do frontend (`npm run build`) | **Aprovado** |
| Compilação/testes do backend (`mvn test`) | **Build aprovado**, mas não há testes automatizados no backend |
| Lint do frontend (`npm run lint`) | **Reprovado**: 1.358 erros e 14 avisos, principalmente de formatação Prettier |
| Criação e leitura de uma tarefa pela API | **Aprovado** com conta de teste descartável |
| Teste completo da interface com conta real | **Não concluído**; o login testado anteriormente foi rejeitado e o fluxo visual não foi validado de ponta a ponta |

Há um arquivo de teste de calendário em `src/lib`, mas o `package.json` não define um comando `test` para executá-lo. O lint também percorre uma segunda árvore `src/src`; convém confirmar qual cópia é mantida antes de corrigir a formatação.

## Pendências prioritárias

### 1. Completar a API para corresponder à interface — bloqueador

O backend atualmente declara apenas rotas de saúde, autenticação, áreas (consulta/criação), preferências e tarefas (consulta/criação). Porém, a interface e o [README.md](./README.md) anunciam ou chamam recursos adicionais. Ainda faltam, entre outros:

- Atualização e exclusão de tarefas (`PATCH/DELETE /api/tasks/:id`), apesar de o frontend já tentar atualizar tarefas e seu status.
- Endpoints de compromissos e metas.
- Atualização/exclusão de áreas.
- Atualização de perfil, alteração de senha e exclusão de conta.

As chamadas a rotas não implementadas retornam 404; já foram observados erros desse tipo no navegador. A tela de recuperação de senha também precisa ser ligada a um fluxo real ou identificada como demonstrativa.

### 2. Completar o ciclo de vida das tarefas

- O cadastro atual salva e lista tarefas, mas não permite concluir, editar ou excluir pelo backend.
- A criação da API não associa a tarefa às áreas ou metas recebidas; a consulta também devolve `areaId` e `goalId` como nulos.
- A caixa de entrada envia tarefas sem data e horário; alinhar esses valores opcionais ao SQL Server para evitar falhas de conversão.
- Criar testes de API para dados obrigatórios/opcionais, validação, persistência, edição, conclusão, exclusão e isolamento entre usuários.

Implementação atual em [ApiController.java](./Backend/src/main/java/com/agiliza/ApiController.java); chamadas do frontend em [agiliza-api.ts](./Frontend/Frontend/src/lib/agiliza-api.ts).

### 3. Preparar qualidade e apresentação

- Corrigir os erros do lint e decidir se `src/src` é código ativo ou uma cópia antiga.
- Adicionar execução automatizada de testes frontend e testes backend; atualmente `mvn test` não encontra testes.
- Revisar a documentação: alinhar a lista de endpoints ao que realmente existe e revisar caracteres corrompidos no README e em mensagens de erro.
- Antes de produção: configurar implantação, HTTPS, armazenamento seguro de sessão, gestão de segredos, backups, logs/monitoramento e política de privacidade.
- Melhorar o health check para verificar também o schema necessário; testar apenas `SELECT 1` não detecta tabelas ou colunas ausentes.

## Roteiro seguro para a apresentação

1. Apresentar o Agiliza como **MVP em desenvolvimento** e mostrar a navegação e o layout responsivo.
2. Demonstrar somente fluxos cuja API esteja disponível: cadastro/login, preferências e criação/listagem de tarefas.
3. Informar que edição/conclusão/exclusão de tarefas, compromissos, metas e funções avançadas de conta ainda dependem da conclusão do backend.
4. Usar conta de demonstração preparada para a apresentação; não exibir credenciais reais nem dados pessoais.

## Critério para considerar concluído

Alinhar todas as telas aos endpoints existentes, concluir as operações de tarefas e demais módulos anunciados, executar testes automatizados dos principais fluxos com dados isolados, corrigir o lint e repetir uma demonstração de ponta a ponta após atualizar a página.
