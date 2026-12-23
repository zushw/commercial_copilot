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
