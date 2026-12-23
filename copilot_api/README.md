# Commercial Copilot API

Overview and known limitations are in the [main README](../README.md).

## How a question is processed

1. The controller authenticates the request and opens a Server-Sent Events stream.
2. The use case returns a cached answer for the same manager and question, if there is one (one hour).
3. Otherwise the LLM returns an execution plan with up to three kinds of task: `SQL_GEN`, `INSIGHT` and `ANSWER_COMPOSITION`. General business questions skip the database.
4. Each task is sent to a worker through an in-memory broker. A task waits for the task it depends on, provided the plan lists that one first.
5. The answer, the insights and the generated SQL are streamed back and cached.

Architecture decisions and project structure are in the [main README](../README.md).

## Setup

You need Docker and a free [Groq API key](https://console.groq.com/keys).

```bash
git clone https://github.com/zushw/commercial_copilot
cd commercial_copilot/copilot_api
cp .env.example .env   # set GROQ_API_KEY
docker compose up --build
```

To try it without any key, set `LLM_PROVIDER=fake`: the whole flow runs against the database, with fixed replies instead of a model.

| `LLM_PROVIDER` | Needs | Default model |
|---|---|---|
| `groq` | `GROQ_API_KEY`, free plan with daily limits | `openai/gpt-oss-120b` (`GROQ_MODEL`) |
| `claude` | `ANTHROPIC_API_KEY`, paid | `claude-haiku-5-5` (`ANTHROPIC_MODEL`) |
| `fake` | nothing | |

The database is created on the first start from [db/init](db/init). To recreate it: `docker compose down -v`.

Without Docker for the API: `docker compose up -d postgres redis`, then `npm ci` and `npm run dev`.

## Usage

`token-gerente-silva` is a demo token for the manager with id `3`, who only sees their own portfolio; `token-admin` sees every manager.

```bash
curl -N -X POST http://localhost:3000/api/v1/copilot/ask \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer token-gerente-silva" \
  -d '{"question": "Which are my 5 best customers by order value in 2026?"}'
```

`GET /health` returns the service status.

## Tests

No database, Redis or API key needed:

```bash
npm ci
npm run typecheck
npm test
```

The database tests are skipped unless `TEST_DATABASE_URL` points to a database with `db/init` loaded:

```bash
docker compose up -d postgres
TEST_DATABASE_URL=postgresql://copilot_reader:copilot_reader@localhost:5434/copilot npm test
```
