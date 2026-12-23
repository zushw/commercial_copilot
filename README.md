# Commercial Copilot

[![CI](https://github.com/zushw/commercial_copilot/actions/workflows/ci.yml/badge.svg)](https://github.com/zushw/commercial_copilot/actions/workflows/ci.yml)

A back-end that answers a portfolio manager's questions about customers and orders in natural language. An LLM plans the steps, writes the SQL query, extracts insights from the result and writes the answer, which is streamed back over Server-Sent Events.

It started as a technical assessment and is being evolved from there, following the [evolution plan](PLANO.md) (in Portuguese).

## What exists today

- TypeScript and Express, organized as Ports & Adapters: the use case knows interfaces, not MySQL, Redis or the LLM provider.
- Plan-and-execute flow: the model returns a list of tasks with dependencies, and an in-process message broker dispatches them to workers.
- LLM adapters for Groq (the one wired in) and Gemini.
- MySQL for data, Redis for caching answers, with an in-memory fallback.
- Jest tests for the use case and the message broker, type check and tests on GitHub Actions.
- Dockerfile and Docker Compose.

## Architecture decisions

**Ports and adapters.** The core declares what it needs (`LlmPort`, `DatabasePort`, `CachePort`, `MessageBrokerPort`) and the adapters implement it. Switching the LLM provider changes one line in the composition root and nothing in the use case, and the tests run without a database, Redis or API key.

**Plan-and-execute.** Instead of a fixed sequence, the model decides which tasks a question needs. A general business question skips the database, which saves a query and avoids answering it from unrelated rows.

**Tasks as a dependency graph.** Each task may depend on another. Tasks that do not depend on each other run concurrently.

**Workers behind a message broker.** The use case sends each task through a queue-like interface, so the in-memory broker could be replaced by a real queue without touching the use case.

**Streaming responses.** A question takes several model calls, so progress is sent over Server-Sent Events while the answer is being built.

**Cache with fallback.** Answers are cached per manager and question for one hour. If Redis cannot be reached at startup, an in-memory map takes its place.

## Simplifications

Inherited from the original assessment, to keep the project easy to run:

- The message broker is a Node `EventEmitter` in the same process, instead of RabbitMQ or SQS. It does not scale across servers.
- Login is simulated by fixed tokens, instead of an identity provider or JWT.
- The LLM providers were chosen for their free tiers.

## Project structure

```
copilot_api/src/
├── core/                        business logic, no external dependencies
│   ├── domain/entities/         UserQuery, CopilotResponse
│   └── application/
│       ├── use-cases/           ProcessCopilotQueryUseCase
│       ├── ports/out/           interfaces for LLM, database, cache and broker
│       └── dtos/                execution plan
├── adapters/
│   ├── in/
│   │   ├── http/                controller and authentication middleware
│   │   └── workers/             SQL, insight and answer workers
│   └── out/
│       ├── ai/                  Groq and Gemini
│       ├── persistence/         MySQL
│       ├── cache/               Redis with in-memory fallback
│       └── messaging/           in-memory broker
└── main/                        server.ts, wires everything together
```

Test files sit next to the code they test.

## Known limitations

This is not safe to expose to real users or real data.

| Limitation | Addressed in |
|---|---|
| No schema or sample data in the repository: you need your own MySQL database | Stage 2 |
| The configured Groq model was retired for free and developer accounts on 2026-08-16 | Stage 2 |
| "Each manager sees only their own data" is only an instruction in the prompt; the code does not enforce it | Stage 3 |
| The only check on the generated SQL is that it starts with `SELECT` | Stage 3 |
| Authentication compares the request with two hardcoded demo tokens | Stage 4 |

Retrieval over documents (with measured quality) and an MCP server are planned for stages 5 to 7.

## Running it

Setup, endpoint and tests are described in [copilot_api/README.md](copilot_api/README.md).

## Diagrams

The files in [`diagrams/`](diagrams) are the **target design drawn at the start of the project**, not a description of the current system. AWS, Kubernetes, deployment pipelines and observability tooling were never implemented.
