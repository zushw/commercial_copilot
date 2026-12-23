# Commercial Copilot API

Overview and known limitations are in the [main README](../README.md).

## How a question is processed

1. The controller authenticates the request and opens a Server-Sent Events stream.
2. The use case returns a cached answer for the same manager and question, if there is one (one hour).
3. Otherwise the LLM returns an execution plan with up to three kinds of task: `SQL_GEN`, `INSIGHT` and `ANSWER_COMPOSITION`. General business questions skip the database.
4. Each task is sent to a worker through an in-memory broker. A task waits for the task it depends on, provided the plan lists that one first.
5. The answer, the insights and the generated SQL are streamed back and cached.

```
src/
├── core/          domain entities, use case and ports (interfaces)
├── adapters/in/   HTTP controller, authentication, workers
├── adapters/out/  Groq and Gemini, MySQL, Redis, message broker
└── main/          composition root
```

## Setup

You need Node 24 or Docker, a Groq API key and a MySQL database with the tables `customers`, `employees`, `orders` and `products`. The expected columns are listed in [MysqlDatabaseAdapter.ts](src/adapters/out/persistence/MysqlDatabaseAdapter.ts).

The model set in [GroqAdapter.ts](src/adapters/out/ai/GroqAdapter.ts) has been retired for free and developer accounts, so you have to replace it with a current one.

```bash
git clone https://github.com/zushw/commercial_copilot
cd commercial_copilot/copilot_api
cp .env.example .env   # fill in the database and API key
docker compose up --build
```

Without Docker: `npm ci` and `npx tsx src/main/server.ts`. If Redis is not reachable, answers are cached in memory.

## Usage

`token-gerente-silva` is a demo token for the manager with id `3`.

```bash
curl -N -X POST http://localhost:3000/api/v1/copilot/ask \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer token-gerente-silva" \
  -d '{"question": "Which are my 5 clients with the highest order volume?"}'
```

`GET /health` returns the service status.

## Tests

No database, Redis or API key needed.

```bash
npm ci
npm run typecheck
npm test
```
