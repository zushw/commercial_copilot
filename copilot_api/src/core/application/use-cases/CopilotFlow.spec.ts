import { ProcessCopilotQueryUseCase } from "./ProcessCopilotQueryUseCase";
import { UserQuery } from "../../domain/entities/UserQuery";
import { CachePort } from "../ports/out/CachePort";
import { DatabasePort } from "../ports/out/DatabasePort";
import { LlmPort } from "../ports/out/LlmPort";
import { InMemoryMessageBroker } from "../../../adapters/out/messaging/InMemoryMessageBroker";
import { CopilotWorkers } from "../../../adapters/in/workers/CopilotWorkers";

// Use case, broker and workers are the real ones; only the outside world is faked.
describe("Copilot flow", () => {
  const insights = ["Customer A buys less each month"];
  let llm: jest.Mocked<LlmPort>;
  let useCase: ProcessCopilotQueryUseCase;

  beforeEach(() => {
    jest.spyOn(console, "log").mockImplementation(() => {});

    llm = {
      generateExecutionPlan: jest.fn().mockResolvedValue([
        { worker: "SQL_GEN", depends_on: null, task: "Fetch" },
        { worker: "INSIGHT", depends_on: "SQL_GEN", task: "Analyze" },
        { worker: "ANSWER_COMPOSITION", depends_on: "INSIGHT", task: "Answer" },
      ]),
      generateSql: jest.fn().mockResolvedValue("SELECT 1"),
      generateInsights: jest.fn().mockResolvedValue(insights),
      generateFinalAnswer: jest.fn().mockResolvedValue("Answer"),
    };
    const database: DatabasePort = {
      getSchemaDefinition: async () => "schema",
      executeReadQuery: async () => [{ id: 1 }],
    };
    const store = new Map<string, string>();
    const cache: CachePort = {
      get: async key => store.get(key) ?? null,
      set: async (key, value) => void store.set(key, value),
    };

    const broker = new InMemoryMessageBroker();
    new CopilotWorkers(broker, database, llm).startListening();
    useCase = new ProcessCopilotQueryUseCase(broker, llm, cache);
  });

  afterEach(() => jest.restoreAllMocks());

  it("uses the insights when writing the final answer", async () => {
    await useCase.execute(new UserQuery("Who buys less?", "3"));

    expect(llm.generateFinalAnswer).toHaveBeenCalledWith("Who buys less?", [{ id: 1 }], insights);
  });

  it("keeps the insights when the response comes from the cache", async () => {
    const query = new UserQuery("Who buys less?", "3");

    const first = await useCase.execute(query);
    const cached = await useCase.execute(query);

    expect(llm.generateExecutionPlan).toHaveBeenCalledTimes(1);
    expect(cached.insights).toEqual(first.insights);
    expect(cached.insights).toEqual(insights);
  });
});
