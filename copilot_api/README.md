# Commercial Copilot API

Overview and known limitations are in the [main README](../README.md).

## How a question is processed

1. A guard checks the token, and the controller opens a Server-Sent Events stream.
2. The use case returns a cached answer for the same manager and question, if there is one (one hour).
3. Otherwise the model says what the question needs: data, analysis of the data, both or neither. General business questions skip the database.
4. When data is needed, the model writes a query, which is checked and run; the analysis comes from its result.
5. The model writes the answer. Progress, answer, insights and the generated SQL are streamed back and cached.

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
| `groq` | `GROQ_API_KEY`, free plan with daily limits | `openai/gpt-oss-120b`, falling back to `qwen/qwen3.8-27b` and `openai/gpt-oss-20b` when one is unavailable (`GROQ_MODEL`) |
| `claude` | `ANTHROPIC_API_KEY`, paid | `claude-haiku-5-5` (`ANTHROPIC_MODEL`) |
| `fake` | nothing | |

The database is created on the first start from [db/init](db/init). To recreate it: `docker compose down -v`.

Without Docker for the API: `docker compose up -d postgres redis`, then `npm ci` and `npm run dev`.

## Usage

The local database comes with three demo accounts, all with the password `copilot-demo-2026`:

| Email | Role | Sees |
|---|---|---|
| `carla@example.com` | manager | portfolio 3 |
| `ana@example.com` | manager | portfolio 1 |
| `admin@example.com` | administrator | every portfolio |

Sign in, then ask. The token lasts 15 minutes.

```bash
TOKEN=$(curl -s -X POST http://localhost:3000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email": "carla@example.com", "password": "copilot-demo-2026"}' | node -pe "JSON.parse(require('fs').readFileSync(0)).accessToken")

curl -N -X POST http://localhost:3000/api/v1/copilot/ask \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"question": "Which are my 5 best customers by order value in 2026?"}'
```

| Endpoint | Who | Limit per minute |
|---|---|---|
| `POST /api/v1/auth/login` | anyone | 5 per address |
| `POST /api/v1/copilot/ask` | signed in, question of up to 500 characters | 10 per user |
| `POST /api/v1/users` | administrator: `email`, `password` (12+), `role`, `managerId` | |
| `GET /health` | anyone | |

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
TEST_DATABASE_URL=postgresql://copilot_reader:copilot_reader@localhost:5434/copilot \
TEST_AUTH_DATABASE_URL=postgresql://copilot_auth:copilot_auth@localhost:5434/copilot npm test
```

## Measuring the search

```bash
docker compose up -d postgres
npm run evaluate
```

It downloads the embedding model on the first run (about 120 MB, into `.models/`), indexes the documents of [knowledge](knowledge) both ways and rewrites [docs/medicao-busca.md](../docs/medicao-busca.md). The quality test also needs `TEST_INDEXER_DATABASE_URL=postgresql://copilot_indexer:copilot_indexer@localhost:5434/copilot`.

A database created before this step needs `docker compose down -v`.

## Documents

`docker compose up` indexes [knowledge](knowledge) before starting the API. Running the API outside Docker needs the index first:

```bash
INDEXER_DATABASE_URL=postgresql://copilot_indexer:copilot_indexer@localhost:5434/copilot npm run index
```

After editing a document, run it again (or `docker compose up -d --build`). Cached answers last one hour.

