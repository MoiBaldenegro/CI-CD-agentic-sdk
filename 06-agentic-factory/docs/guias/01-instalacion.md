# Instalación

Esta guía deja la fábrica corriendo en tu máquina, con Postgres y un agente autenticado. Al final podrás abrir el dashboard y forzar un tick.

## Requisitos

| Requisito | Para qué | Comprobación |
| --- | --- | --- |
| Node.js 20+ y pnpm | Compilar y correr la fábrica | `node -v`, `pnpm -v` |
| Docker Desktop | Postgres local | `docker info` |
| GitHub CLI (`gh`) autenticado | Issues, commits y CI | `gh auth status` |
| Claude Code **o** OpenCode | Ejecutar el trabajo | `claude --version` / `opencode --version` |
| Git | Clonar y publicar | `git --version` |

La fábrica **no** necesita claves de API de modelos. Usa la sesión ya autenticada de `claude` o `opencode`. Para Claude Code, inicia sesión una vez ejecutando `claude` y siguiendo el flujo de login; la fábrica reutiliza esa suscripción.

## 1. Instalar dependencias

```bash
cd 06-agentic-factory
pnpm install
```

## 2. Crear el archivo de entorno

```bash
cp .env.example .env
```

En Windows sin bash:

```powershell
Copy-Item .env.example .env
```

Edita `.env` y revisa como mínimo:

| Variable | Valor recomendado |
| --- | --- |
| `HOST` | `127.0.0.1` (no lo expongas sin API key). |
| `PORT` | `3010`. |
| `API_KEY` | Una cadena larga si vas a exponer la API; vacía en local. |
| `GITHUB_OWNER` | Tu usuario u organización; vacío usa el de `gh`. |
| `FACTORY_GIT_NAME` / `FACTORY_GIT_EMAIL` | Identidad de los commits de la fábrica; vacío usa `git config --global`. |
| `DEFAULT_AGENT` | `claude-code` u `opencode`. |

El resto de variables tiene valores por defecto razonables. La referencia completa está en [Configuración](../referencia/configuracion.md).

## 3. Levantar Postgres

```bash
pnpm db:up
```

Esto arranca el contenedor `agentic-factory-postgres` en `127.0.0.1:5433` con usuario, contraseña y base `factory` / `factory` / `agentic_factory`. Los datos persisten en el volumen `agentic-factory-pg`.

Si prefieres no usar Postgres, pon `PERSISTENCE=memory` en `.env` y sáltate este paso. Perderás el historial al reiniciar.

## 4. Compilar y arrancar

```bash
pnpm build
pnpm start
```

Para desarrollo con recarga:

```bash
pnpm start:dev
```

Deberías ver en el log:

```
GlobalModule  persistence=postgres
InfrastructureModule  persistence=postgres defaultAgent=claude-code
```

Si `HOST` no es localhost y `API_KEY` está vacía, `main.ts` imprime un aviso de seguridad.

## 5. Comprobar que responde

Abre <http://127.0.0.1:3010/>. El dashboard pide la API key solo si la definiste; la guarda en `localStorage` de ese navegador.

También puedes comprobarlo por HTTP:

```bash
curl http://127.0.0.1:3010/orchestrator
```

Respuesta esperada (resumida):

```json
{
  "config": {
    "enabled": true,
    "pollIntervalMs": 60000,
    "maxConcurrentRuns": 1,
    "maxRunsPerProjectPerDay": 20,
    "maxOpenIssues": 20,
    "rateLimitPauseAt": 0.9,
    "maxAttempts": 2,
    "maxIdleRuns": 3,
    "agentCooldownMs": 1800000,
    "autoTriage": true
  },
  "pause": null
}
```

Si definiste `API_KEY`, añade el header:

```bash
curl -H "x-api-key: TU_CLAVE" http://127.0.0.1:3010/orchestrator
```

## 6. Forzar un tick (opcional)

El orquestador corre solo cada 60 s. Para no esperar:

```bash
curl -X POST http://127.0.0.1:3010/orchestrator/tick
```

Sin proyectos en autopilot no hará nada; es la forma de comprobar que el bucle está vivo.

## 7. Verificar la instalación

```bash
pnpm test
pnpm lint
```

Los tests no necesitan Postgres ni agentes: usan dobles de los puertos.

## Siguiente paso

Con la fábrica corriendo, sigue [Crear un proyecto](02-crear-proyecto.md).

## Notas por plataforma

- **Windows:** usa Git Bash o PowerShell. Los avisos `LF will be replaced by CRLF` de git son inofensivos. Si `claude` no está en el `PATH`, define `CLAUDE_BIN` con la ruta al ejecutable (la fábrica busca `~/.local/bin/claude.exe` como respaldo).
- **OpenCode en Windows:** define `OPENCODE_BIN` si el ejecutable no está en `PATH`; la fábrica también busca en `%APPDATA%\npm`, `~/.opencode/bin` y `%LOCALAPPDATA%\opencode\bin`.
- **Docker:** si el puerto 5433 está ocupado, cambia `DB_PORT` en `.env` y en `docker-compose.yml` (o usa otro compose). Mantén ambos valores iguales.
- **Sin Docker:** apunta `DB_*` a un Postgres existente o usa `PERSISTENCE=memory`.
