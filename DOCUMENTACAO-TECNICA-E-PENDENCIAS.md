# Agiliza — documentação técnica e pontos de integração

**Revisado em:** 17 de novembro de 2026  
**Escopo:** leitura do código-fonte e validações locais disponíveis. A existência de uma rota ou de uma tela não significa, por si só, que o fluxo completo foi testado com um banco real.

## 1. Visão geral

O Agiliza é uma aplicação web para organizar tarefas, compromissos, áreas da vida, metas e preferências de rotina. O projeto já reúne uma interface ampla, uma API Spring Boot e scripts para desenvolvimento local e criação do banco SQL Server. O frontend compila para produção.

O estado atual é melhor descrito como **MVP em desenvolvimento**. Há fluxos conectados entre interface e API, operações incompletas em alguns recursos, validações de integração pendentes e problemas no lint. A API oficial está identificada como `/api`; as rotas antigas de demonstração só são registradas com o perfil local.

## 2. Tecnologias e estrutura

| Parte | Implementação observada |
|---|---|
| Frontend | React 19, TypeScript, TanStack Start/Router, Vite, Tailwind CSS e componentes Radix/shadcn |
| Backend integrado | Java 25, Spring Boot 3.5.16, JDBC e endpoints REST em `/api` |
| Persistência legada | JPA separado, habilitado somente no perfil `local` |
| Banco principal | Microsoft SQL Server, configurado por variáveis de ambiente |
| Autenticação integrada | Sessão bearer aleatória; o banco guarda o hash do token. A validade configurada é de 30 dias |
| Inicialização local | `start-dev.cmd` e `start-dev.ps1` iniciam os serviços e verificam as portas e dependências |

O fluxo principal do frontend está em `Frontend/src`: rotas em `Frontend/src/routes`, componentes compartilhados em `Frontend/src/components` e chamadas à API em `Frontend/src/lib`. A configuração do Vite encaminha `/api` ao backend local, com possibilidade de definir outro destino.

Também existe uma árvore adicional `Frontend/src/src` com cópias de arquivos de interface e rotas. Ela não contém todas as integrações presentes na árvore principal e aumenta o risco de editar ou validar a cópia errada. Confirmar se é resíduo antigo antes de removê-la.

## 3. Funcionalidades implementadas

### Interface

- Cadastro, login e rotas protegidas por sessão.
- Onboarding para preferências de rotina e áreas.
- Visão inicial, tarefas, caixa de entrada, agenda semanal, áreas, metas e histórico.
- Pesquisa, organização visual de tarefas, criação e edição de tarefas, subtarefas, reagendamento com motivo e histórico de alterações.
- Cronômetro de tarefas com tempo acumulado persistido e recorrências diárias, semanais e mensais.
- Criação/edição/exclusão de compromissos, gerenciamento de áreas e operações de metas.
- Perfil, preferências, troca de senha e exclusão de conta.
- Componentes responsivos e utilitários para calendário e priorização.

### API integrada (`/api`)

- Saúde da aplicação e conexão ao banco.
- Cadastro, login, consulta da sessão atual, logout, perfil, alteração de senha e exclusão de conta.
- CRUD de áreas, compromissos e metas.
- Leitura e gravação de preferências.
- CRUD de tarefas, subtarefas e histórico de alterações; criação de ocorrências recorrentes.
- Início/pausa do cronômetro e persistência de sessões de execução.

Os endpoints de recursos pessoais, com exceção de cadastro e login, passam pelo interceptor bearer. As consultas principais filtram registros pelo usuário autenticado.

### Banco e ambiente

- `CREATE DATABASE.txt` cria o banco se necessário. As migrations Flyway em `Backend/src/main/resources/db/migration` são a fonte de verdade para criar e atualizar o schema SQL Server.
- A migration V5 preserva áreas existentes, inclusive nomes duplicados; novas áreas com nome já usado pelo mesmo usuário são recusadas pela API.
- No perfil padrão, a API JDBC usa as tabelas singulares `dbo.*`; controladores, serviços e repositórios legados de demonstração dependem do perfil `local` e de um modelo JPA separado. O script de desenvolvimento ativa esse perfil explicitamente.
- `.env.example` documenta as configurações necessárias sem incluir valores locais. O conteúdo de `.env` não foi lido nem reproduzido neste documento.
- O health check consulta o banco e informa indisponibilidade com HTTP 503 quando a conexão falha.

## 4. Mapa resumido da API integrada

| Recurso | Operações existentes |
|---|---|
| Saúde | `GET /api/health` |
| Autenticação | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout` |
| Conta | `PATCH /api/account/profile`, `PUT /api/auth/password`, `DELETE /api/account` |
| Tarefas | `GET/POST /api/tasks`, `PATCH/DELETE /api/tasks/{taskId}`, `POST /api/tasks/{taskId}/timer/{start,pause}`, CRUD de subtarefas, `GET /api/tasks/{taskId}/history` |
| Compromissos | `GET/POST /api/appointments`, `PATCH/DELETE /api/appointments/{appointmentId}` |
| Áreas | `GET/POST /api/areas`, `PATCH/DELETE /api/areas/{areaId}` |
| Metas | `GET/POST /api/goals`, `PATCH/DELETE /api/goals/{goalId}` |
| Preferências | `GET/PUT /api/preferences` |

As operações acima foram conferidas no código. Os testes de integração usam H2 em modo de compatibilidade com SQL Server; a execução contra uma instância SQL Server real continua pendente.

## 5. Pontos de melhoria e integrações pendentes

### Prioridade alta — completar o planejamento inteligente

1. **Gerar agenda considerando disponibilidade e compromissos.** Preferências de disponibilidade e eventos são persistidos, mas ainda não há algoritmo para encaixar tarefas, detectar sobrecarga ou apresentar conflitos de horário.
2. **Completar lembretes.** Não há serviço de envio de e-mail/push configurado. Definir o canal e integrar um provedor antes de anunciar notificações entregues.
3. **Editar séries recorrentes.** A criação e geração das ocorrências estão implementadas, mas a edição individual versus edição da série ainda não está disponível na interface/API.
4. **Concluir recuperação de senha.** A tela `/recuperar-senha` ainda não executa um fluxo com token de uso único, validade e envio de e-mail.

### Prioridade média — qualidade, testes e manutenção

1. **Validar com SQL Server real e Java 25.** O ambiente de desenvolvimento disponível usa JDK 17; os testes foram executados com `-Djava.version=17`.
2. **Ampliar a cobertura do contrato `/api`.** As funcionalidades de execução, recorrência e migrations possuem testes de integração; preferências, agendas e isolamento de dados ainda precisam de cobertura mais extensa.
3. **Manter isolada a árvore ativa do frontend.** A cópia `Frontend/src/src` permanece no workspace e pode confundir futuras alterações; foi mantida intacta por não fazer parte do fluxo ativo.

### Antes de produção

- Configurar implantação, HTTPS, gestão de segredos, backups, logs, monitoramento e processo de recuperação.
- Rever o armazenamento de bearer token no `localStorage` e a política de sessão para o contexto de publicação.
- Definir política de privacidade, retenção e exclusão de dados.
- Validar CORS, limites de requisição, tratamento de erros e migrações no ambiente de destino.
- Fazer demonstração ponta a ponta usando uma conta e dados de teste, sem credenciais pessoais.

## 6. Validações realizadas nesta revisão

| Comando | Resultado | Observação |
|---|---|---|
| `npm run build` em `Frontend` | **Aprovado** | Build de produção concluído. Isso não comprova integração em execução com o SQL Server. |
| `npx tsc --noEmit` em `Frontend` | **Aprovado** | Inclui a árvore de rotas ainda presente em `Frontend/src/src`. |
| `npm run test` em `Frontend` | **Aprovado** | 9 testes executados; 0 falhas. |
| ESLint dos arquivos frontend alterados | **Aprovado** | `TaskDetailsDialog`, `TaskCards`, `agiliza-api` e rota principal. |
| `mvn '-Djava.version=17' test` em `Backend` | **Aprovado** | 14 testes executados; 0 falhas, 0 erros e 0 ignorados. JDK 17 foi usado porque JDK 25 não está disponível neste ambiente. |
| Migrations Flyway | **Aprovado em H2** | Banco H2 em modo de compatibilidade SQL Server; criação limpa e migrações até V5. Não foi executada contra uma instância SQL Server real. |

## 7. Referências principais

- [README.md](./README.md) — instruções e configuração geral.
- [CREATE DATABASE.txt](./CREATE%20DATABASE.txt) — script T-SQL do banco principal.
- [Backend/pom.xml](./Backend/pom.xml) — dependências e versão Java configurada.
- [Backend/README.md](./Backend/README.md) — API oficial, persistência local e migrations.
- [Backend/src/main/resources/db/migration/](./Backend/src/main/resources/db/migration/) — schema SQL Server versionado.
- [Backend/src/main/java/com/agiliza/ApiController.java](./Backend/src/main/java/com/agiliza/ApiController.java) — endpoints integrados em `/api`.
- [Backend/src/main/java/com/agiliza/security/AuthInterceptor.java](./Backend/src/main/java/com/agiliza/security/AuthInterceptor.java) — verificação de sessão bearer.
- [Backend/src/test/java/com/agiliza/UserTaskIntegrationTest.java](./Backend/src/test/java/com/agiliza/UserTaskIntegrationTest.java) — testes existentes para rotas legadas.
- [Frontend/src/lib/agiliza-api.ts](./Frontend/src/lib/agiliza-api.ts) — funções de acesso à API usadas pela interface.
- [Frontend/src/lib/api.ts](./Frontend/src/lib/api.ts) — cliente HTTP e tratamento de sessão/erros.
- [Frontend/src/routes/index.tsx](./Frontend/src/routes/index.tsx) — telas principais de tarefas, agenda, áreas e metas.
- [Frontend/src/routes/recuperar-senha.tsx](./Frontend/src/routes/recuperar-senha.tsx) — fluxo de recuperação atualmente demonstrativo.
- [start-dev.ps1](./start-dev.ps1) — inicialização dos serviços no ambiente local.
