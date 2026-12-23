# Commercial Copilot

[![CI](https://github.com/zushw/commercial_copilot/actions/workflows/ci.yml/badge.svg)](https://github.com/zushw/commercial_copilot/actions/workflows/ci.yml)

A back-end that answers, in natural language, the questions a portfolio manager of a fictional food wholesaler has about customers and orders. An LLM plans the steps, writes the SQL query, extracts insights from the result and writes the answer, which is streamed back over Server-Sent Events.

It started as a technical assessment and is being evolved from there, following the [evolution plan](PLANO.md) (in Portuguese).

## What exists today

- TypeScript and Express, organized as Ports & Adapters: the use case knows interfaces, not MySQL, Redis or the LLM provider.
- Plan-and-execute flow: the model returns a list of tasks with dependencies, and an in-process message broker dispatches them to workers.
- Swappable model provider, chosen by an environment variable: Groq (default), Claude, or a fake one that needs no key.
- PostgreSQL with fictional sample data (5 managers, 60 customers, 40 products, 1,000 orders), Redis for caching answers, with an in-memory fallback.
- Jest tests, including the database adapter against a real PostgreSQL; type check, tests and image build on GitHub Actions.
- One command to run everything with Docker Compose.

## Who can see what

The model writes SQL, and a prompt can be manipulated, so **the permission does not depend on the model**. Assume it writes the worst possible query:

| Barrier | What it stops |
|---|---|
| Row level security in PostgreSQL: the API states who is asking in each transaction | Reading another manager's rows, with or without a filter in the query |
| The query is read with PostgreSQL's parser: one `SELECT`, application tables and listed functions only | Writes, system tables, hidden SQL, slow functions, pretending to be someone else |
| A role that can only read, cannot call `set_config`, and has a 5 second limit | The same attempts, if the check above had a flaw |

The attacks are tests against a real PostgreSQL: [PostgresDatabaseAdapter.spec.ts](copilot_api/src/adapters/out/persistence/PostgresDatabaseAdapter.spec.ts) and [assertSafeQuery.spec.ts](copilot_api/src/adapters/out/persistence/assertSafeQuery.spec.ts). This does **not** prevent prompt injection: it limits what an injected prompt can reach. What is still open is mapped in the [plan](PLANO.md).

## Architecture decisions

**Ports and adapters.** The core declares what it needs (`LlmPort`, `DatabasePort`, `CachePort`, `MessageBrokerPort`) and the adapters implement it. Most tests run without a database, Redis or API key.

**One operation per model provider.** A provider only receives messages and returns text (`LlmPort`). The prompts live in a single place (`CopilotAssistant`), so adding a provider does not copy them and switching is a matter of configuration.

**Plan-and-execute.** Instead of a fixed sequence, the model decides which tasks a question needs. A general business question skips the database, which saves a query and avoids answering it from unrelated rows.

**Tasks as a dependency graph.** Each task may depend on another. Tasks that do not depend on each other run concurrently.

**Workers behind a message broker.** The use case sends each task through a queue-like interface, so the in-memory broker could be replaced by a real queue without touching the use case.

**Streaming responses.** A question takes several model calls, so progress is sent over Server-Sent Events while the answer is being built.

**Cache with fallback.** Answers are cached per manager and question for one hour. If Redis cannot be reached at startup, an in-memory map takes its place.

## Simplifications

Inherited from the original assessment, to keep the project easy to run:

- The message broker is a Node `EventEmitter` in the same process, instead of RabbitMQ or SQS. It does not scale across servers.
- Login is simulated by fixed tokens, instead of an identity provider or JWT.
- The default provider was chosen for its free tier. The Claude adapter is tested with simulated replies only, never against the paid API.

## Project structure

```
copilot_api/src/
├── core/                        business logic, no external dependencies
│   ├── domain/entities/         UserQuery, CopilotResponse
│   └── application/
│       ├── use-cases/           ProcessCopilotQueryUseCase
│       ├── services/            CopilotAssistant: the prompts
│       ├── ports/out/           interfaces for model, database, cache and broker
│       └── dtos/                execution plan
├── adapters/
│   ├── in/
│   │   ├── http/                controller and authentication middleware
│   │   └── workers/             SQL, insight and answer workers
│   └── out/
│       ├── ai/                  Groq, Claude and fake
│       ├── persistence/         PostgreSQL and the check of generated SQL
│       ├── cache/               Redis with in-memory fallback
│       └── messaging/           in-memory broker
└── main/                        server.ts, wires everything together

copilot_api/db/init/             schema, sample data and permission rules
copilot_api/scripts/             sample data generator
```

Test files sit next to the code they test.

## Known limitations

This is not safe to expose to real users or real data.

| Limitation | Addressed in |
|---|---|
| Authentication compares the request with two hardcoded demo tokens, so the permission is only as good as that | Stage 4 |
| Internal error messages are sent to whoever asked, including when the model refuses a request | Stage 4 |
| Advice questions are answered from the model's general knowledge, so it may suggest offers that no company policy allows | Stages 5 and 6 |
| The model only sees the first characters of a large query result | Stage 6 |

Retrieval over documents (with measured quality) and an MCP server are planned for stages 5 to 7.

## Running it

Setup, endpoint and tests are described in [copilot_api/README.md](copilot_api/README.md).

## Diagrams

The files in [`diagrams/`](diagrams) are the **target design drawn at the start of the project**, not a description of the current system. AWS, Kubernetes, deployment pipelines and observability tooling were never implemented.
