/** @jest-environment ./jest.model-environment.js */
import { E5Embedder } from "../adapters/out/ai/E5Embedder";
import { PostgresKnowledgeRepository } from "../adapters/out/persistence/PostgresKnowledgeRepository";
import { measure } from "../core/application/services/retrievalMetrics";
import { ASKERS, index, managerOfCustomer, questions, Result, run } from "./retrieval";
import { CHOSEN, PASSAGES } from "../core/application/services/DocumentSearch";

// Measured on 2026-12-23: 0.89 and 0.74 over the 35 questions with an answer.
const FLOOR = { hitAt5: 0.85, mrr: 0.7 };

// Needs the database and the embedding model. Skipped when the URLs are not set.
const readerUrl = process.env.TEST_DATABASE_URL;
const indexerUrl = process.env.TEST_INDEXER_DATABASE_URL;
const describeWithDatabase = readerUrl && indexerUrl ? describe : describe.skip;

describeWithDatabase("retrieval quality", () => {
  let repository: PostgresKnowledgeRepository;
  let results: Result[];

  beforeAll(async () => {
    repository = new PostgresKnowledgeRepository(readerUrl!, indexerUrl);
    const embedder = new E5Embedder();
    await index(repository, embedder, CHOSEN.chunking);
    results = await run(repository, embedder, CHOSEN.chunking, CHOSEN.method, questions());
  }, 300_000);

  afterAll(() => repository.close());

  // Floors a little below the measured values: a change that lowers quality fails here.
  it("keeps finding the right passages", () => {
    const metrics = measure(results);

    expect(metrics.hitAt5).toBeGreaterThanOrEqual(FLOOR.hitAt5);
    expect(metrics.mrr).toBeGreaterThanOrEqual(FLOOR.mrr);
  });

  // 33 of 35 when measured: what the model reads must hold the answer.
  it("puts the right passage among those sent to the model", () => {
    const answerable = results.filter(result => result.expected.length > 0);
    const reached = answerable.filter(result => result.returned.some(refs => refs.some(ref => result.expected.includes(ref))));

    expect(reached.length / answerable.length).toBeGreaterThanOrEqual(0.9);
  });

  it("never returns a visit note of another portfolio", () => {
    const leaks = results.flatMap(({ question, customers }) =>
      customers
        .filter(customer => customer !== null && managerOfCustomer(customer) !== ASKERS[question.asker].managerId)
        .map(customer => ({ question: question.id, customer })));

    expect(leaks).toEqual([]);
  });

  it("does return the visit notes of the asker's own customers", () => {
    expect(results.some(result => result.customers.some(customer => customer !== null))).toBe(true);
  });
});
