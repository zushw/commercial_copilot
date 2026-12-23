# Commercial Copilot

[![CI](https://github.com/zushw/commercial_copilot/actions/workflows/ci.yml/badge.svg)](https://github.com/zushw/commercial_copilot/actions/workflows/ci.yml)

A back-end that answers, in natural language, the questions a portfolio manager of a fictional food wholesaler has about customers and orders. An LLM plans the steps, writes the SQL query, extracts insights from the result and writes the answer, which is streamed back over Server-Sent Events.

It started as a technical assessment and is being evolved from there, following the [evolution plan](PLANO.md) (in Portuguese).

## What exists today

- TypeScript and NestJS, organized as Ports & Adapters: the use case knows interfaces, not NestJS, PostgreSQL, Redis or the model provider.
- Plan-and-execute flow: the model first says what a question needs (data, analysis or neither), and only those steps run.
- Swappable model provider, chosen by an environment variable: Groq (default), Claude, or a fake one that needs no key.
- PostgreSQL with fictional sample data (5 managers, 60 customers, 22 products, 1,000 orders), Redis for caching answers, with an in-memory fallback.
- Jest tests, including the database adapter against a real PostgreSQL; type check, tests and image build on GitHub Actions.
- One command to run everything with Docker Compose.

## Who can see what

Users sign in with email and password (stored as Argon2id hashes) and receive a JWT valid for 15 minutes. A manager asks about their own portfolio; an administrator sees every portfolio and is the only one who creates users. Questions and sign-in attempts are rate limited, and error messages carry no internal detail.

The model writes SQL, and a prompt can be manipulated, so **the permission does not depend on the model**. Assume it writes the worst possible query:

| Barrier | What it stops |
|---|---|
| Row level security in PostgreSQL: the API states who is asking in each transaction | Reading another manager's rows, with or without a filter in the query |
| The query is read with PostgreSQL's parser: one `SELECT`, application tables and listed functions only | Writes, system tables, hidden SQL, slow functions, pretending to be someone else |
| A role that can only read, cannot call `set_config`, and has a 5 second limit | The same attempts, if the check above had a flaw |

The attacks are tests against a real PostgreSQL: [PostgresDatabaseAdapter.spec.ts](copilot_api/src/adapters/out/persistence/PostgresDatabaseAdapter.spec.ts) and [assertSafeQuery.spec.ts](copilot_api/src/adapters/out/persistence/assertSafeQuery.spec.ts). This does **not** prevent prompt injection: it limits what an injected prompt can reach. What is still open is mapped in the [plan](PLANO.md).

## Answers from documents, with their source

The assistant also answers from the company documents (policies, product sheets, visit notes). The model decides whether a question needs the database, the documents or both; when both, they are consulted at the same time.

- The answer cites passages by number, and the response lists them as `sources`. The names are filled in by the code, and a number the model was not given is removed.
- It is instructed to answer only from what it was given and to say it does not know otherwise. **How often it gets this right is not measured yet.**
- Embeddings come from `multilingual-e5-small`, running locally; search by meaning and by words (PostgreSQL) are combined.
- Visit notes follow the same row level security as their customer.
- Search quality is measured on 40 questions with an answer key: [results](docs/medicao-busca.md) (in Portuguese). A test fails if it drops.

## Architecture decisions

**Ports and adapters.** The core declares what it needs (`LlmPort`, `DatabasePort`, `CachePort`, `UserRepository`, `PasswordHasher`, `TokenService`) and the adapters implement it. NestJS only wires them together: no core class carries a framework decorator. Most tests run without a database, Redis or API key.

**One operation per model provider.** A provider only receives messages and returns text (`LlmPort`). The prompts live in a single place (`CopilotAssistant`), so adding a provider does not copy them and switching is a matter of configuration.

**Plan, then execute.** Instead of a fixed sequence, the model decides what a question needs. A general business question skips the database, which saves a query and avoids answering it from unrelated rows. The steps themselves are plain function calls, because each one depends on the previous.

**Streaming responses.** A question takes several model calls, so progress is sent over Server-Sent Events while the answer is being built.

**Cache with fallback.** Answers are cached per manager and question for one hour. If Redis cannot be reached at startup, an in-memory map takes its place.

## Simplifications

Inherited from the original assessment, to keep the project easy to run:

- Accounts are kept by the application itself, instead of an identity provider.
- The default provider was chosen for its free tier. The Claude adapter is tested with simulated replies only, never against the paid API.

## Project structure

```
copilot_api/src/
├── core/                        business logic, no external dependencies
│   ├── domain/entities/         UserQuery, CopilotResponse
│   └── application/
│       ├── use-cases/           ProcessCopilotQueryUseCase
│       ├── services/            prompts, chunking and search metrics
│       ├── ports/out/           interfaces for model, database, cache and sign-in
│       └── dtos/                execution plan
├── adapters/
│   ├── in/http/                 controllers and guards
│   └── out/
│       ├── ai/                  Groq, Claude and fake
│       ├── persistence/         PostgreSQL and the check of generated SQL
│       ├── auth/                password hashing and tokens
│       └── cache/               Redis with in-memory fallback
├── evaluation/                  search measurement
└── main/                        NestJS module and entry point

copilot_api/db/init/             schema, sample data and permission rules
copilot_api/knowledge/           fictional documents and the question set
copilot_api/scripts/             sample data generator
```

Test files sit next to the code they test.

## Known limitations

This is not safe to expose to real users or real data.

| Limitation | Addressed in |
|---|---|
| A token cannot be revoked: it stays valid until it expires, up to 15 minutes | Not scheduled |
| Request limits are counted in memory, per instance | Not scheduled |
| Advice questions are answered from the model's general knowledge, so it may suggest offers that no company policy allows | Stages 5 and 6 |
| The model only sees the first characters of a large query result | Stage 6 |

Retrieval over documents (with measured quality) and an MCP server are planned for stages 5 to 7.

## Running it

Setup, endpoint and tests are described in [copilot_api/README.md](copilot_api/README.md).

## Diagrams

The files in [`diagrams/`](diagrams) are the **target design drawn at the start of the project**, not a description of the current system. AWS, Kubernetes, deployment pipelines and observability tooling were never implemented.
