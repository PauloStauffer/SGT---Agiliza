# Agiliza

Sistema de Gestão de Tempo desenvolvido para organizar tarefas, compromissos e áreas da vida.

## Backend e banco de dados

O backend usa Java 25, Spring Boot 3.5.16, JDBC e SQL Server. Instale o JDK 25 e configure `JAVA_HOME`/`PATH` antes de iniciar. Execute [`CREATE DATABASE.txt`](./CREATE%20DATABASE.txt) para criar o banco `agiliza`; as migrations Flyway em `Backend/src/main/resources/db/migration` criam ou atualizam o esquema ao iniciar a API. Em um banco Agiliza não vazio criado pelo script anterior, o Flyway adota a versão 1 e aplica as migrations seguintes. Faça backup antes de atualizar um banco com dados importantes.

Crie um arquivo `.env` na raiz com as credenciais do SQL Server:

```env
DB_USER=seu_usuario
DB_PASSWORD=sua_senha
DB_SERVER=localhost
DB_NAME=agiliza
DB_PORT=1433
PORT=3000
```

O Spring Boot não carrega `.env` automaticamente. Ao iniciar pelo PowerShell, importe as variáveis:

```powershell
Get-Content ..\.env | ForEach-Object {
  if ($_ -match '^\s*([^#=]+)\s*=\s*(.*)\s*$') {
    [Environment]::SetEnvironmentVariable($Matches[1].Trim(), $Matches[2].Trim(), 'Process')
  }
}
mvn spring-boot:run
```

Para a instância padrão `MSSQLSERVER`, use `DB_SERVER=localhost` e `DB_PORT=1433`. Se o teste em `localhost:1433` falhar, habilite `TCP/IP` no SQL Server Configuration Manager e reinicie o serviço do SQL Server.

Não versione o `.env`. A API usa sessões bearer com tokens aleatórios; somente o hash do token fica armazenado no banco e a sessão expira após 30 dias.

`/api/**` é a API oficial e usa JDBC/SQL Server no schema `dbo`. Os antigos endpoints de demonstração usam um modelo JPA no schema separado `legacy` e só são registrados com o perfil explícito `local`; não ative esse perfil fora do desenvolvimento.

Inicie a API a partir da pasta `Backend` (é necessário ter Maven instalado):

```sh
cd Backend
mvn spring-boot:run
```
### SCRIPT DE INICIALIZAÇÂO

Para iniciar backend e frontend juntos, abra o PowerShell na raiz e execute:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\start-dev.ps1
```

O script abre dois terminais separados, importa o `.env` para o backend e mostra o endereço do health check. Para parar, use `Ctrl+C` nos dois terminais.

Verifique a API e a conexão ao banco em `GET http://localhost:3000/api/health`.

### Endpoints

- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout`
- `PUT /api/auth/password`, `PATCH /api/account/profile`, `DELETE /api/account`
- `GET|POST /api/tasks`, `PATCH|DELETE /api/tasks/:id`
- `GET|POST /api/appointments`, `PATCH|DELETE /api/appointments/:id`
- `GET|POST /api/areas`, `PATCH|DELETE /api/areas/:id`
- `GET|POST /api/goals`, `DELETE /api/goals/:id`
- `GET|PUT /api/preferences`

Todos os recursos pessoais exigem `Authorization: Bearer <token>` e s?o limitados ao usu?rio autenticado.

## Frontend

O servidor Vite encaminha `/api` para `http://localhost:3000`. Com o backend iniciado, abra outro terminal:

```sh
cd Frontend
npm install
npm run dev
```

Em outro ambiente, defina `VITE_API_URL` no frontend como a URL base da API, sem `/api` no final.


mvn spring-boot:run