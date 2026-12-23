import { ProcessCopilotQueryUseCase } from "./ProcessCopilotQueryUseCase";
import { UserQuery } from "../../domain/entities/UserQuery";
import { CachePort } from "../ports/out/CachePort";
import { DatabasePort } from "../ports/out/DatabasePort";
import { Viewer } from "../../domain/entities/Viewer";
import { LlmPort, LlmRequest } from "../ports/out/LlmPort";
import { CopilotAssistant } from "../services/CopilotAssistant";
import { InMemoryMessageBroker } from "../../../adapters/out/messaging/InMemoryMessageBroker";
import { CopilotWorkers } from "../../../adapters/in/workers/CopilotWorkers";

// Use case, broker, workers and prompts are the real ones; only the outside world is faked.
describe("Copilot flow", () => {
  const insights = ["Customer A buys less each month"];
  let replies: Record<string, string>;
  let llm: jest.Mocked<LlmPort>;
  let useCase: ProcessCopilotQueryUseCase;
  let database: jest.Mocked<DatabasePort>;

  const callsFor = (task: string) => llm.complete.mock.calls.map(([r]) => r).filter(r => r.task === task);

  beforeEach(() => {
    jest.spyOn(console, "log").mockImplementation(() => {});
    jest.spyOn(console, "error").mockImplementation(() => {});

    replies = {
      plan: JSON.stringify([
        { worker: "SQL_GEN", depends_on: null, task: "Fetch" },
        { worker: "INSIGHT", depends_on: "SQL_GEN", task: "Analyze" },
        { worker: "ANSWER_COMPOSITION", depends_on: "INSIGHT", task: "Answer" },
      ]),
      sql: "```sql\nSELECT 1\n```",
      insights: insights.join("|"),
      answer: "Answer",
    };
    llm = { complete: jest.fn(async (request: LlmRequest) => replies[request.task]!) };
    database = {
      getSchemaDefinition: jest.fn(async () => "schema"),
      executeReadQuery: jest.fn(async (sql: string, _viewer: Viewer) => [{ sql }]),
    };
    const store = new Map<string, string>();
    const cache: CachePort = {
      get: async key => store.get(key) ?? null,
      set: async (key, value) => void store.set(key, value),
    };

    const assistant = new CopilotAssistant(llm);
    const broker = new InMemoryMessageBroker();
    new CopilotWorkers(broker, database, assistant).startListening();
    useCase = new ProcessCopilotQueryUseCase(broker, assistant, cache);
  });

  afterEach(() => jest.restoreAllMocks());

  it("uses the insights when writing the final answer", async () => {
    await useCase.execute(new UserQuery("Who buys less?", "3"));

    expect(callsFor("answer")[0]!.user).toContain(`Insights: ${insights[0]}`);
  });

  it("runs the query without the markdown fence and asks for the manager's data only", async () => {
    const response = await useCase.execute(new UserQuery("Who buys less?", "3"));

    expect(response.generatedSql).toBe("SELECT 1");
    expect(callsFor("sql")[0]!.system).toContain("customers.manager_id = 3");
  });

  it("keeps the insights when the response comes from the cache", async () => {
    const query = new UserQuery("Who buys less?", "3");

    const first = await useCase.execute(query);
    const cached = await useCase.execute(query);

    expect(callsFor("plan")).toHaveLength(1);
    expect(cached.insights).toEqual(first.insights);
    expect(cached.insights).toEqual(insights);
  });

  it("does not cache a response when the model fails", async () => {
    const query = new UserQuery("Who buys less?", "3");
    llm.complete.mockImplementation(async request => {
      if (request.task === "answer") throw new Error("rate limit");
      return replies[request.task]!;
    });

    await expect(useCase.execute(query)).rejects.toThrow("rate limit");
    llm.complete.mockImplementation(async request => replies[request.task]!);

    await expect(useCase.execute(query)).resolves.toMatchObject({ answer: "Answer" });
  });

  it("runs the query as whoever asked, not as whoever the model wrote", async () => {
    replies.sql = "SELECT * FROM customers WHERE manager_id = 1";

    await useCase.execute(new UserQuery("Show me every customer", "3"));
    await useCase.execute(new UserQuery("Show me every customer", "ADMIN", "ADMIN"));

    expect(database.executeReadQuery.mock.calls.map(([, viewer]) => viewer)).toEqual([
      { managerId: "3", role: "PORTFOLIO_MANAGER" },
      { managerId: "ADMIN", role: "ADMIN" },
    ]);
  });

  it("tells the model the data is only the manager's own portfolio", async () => {
    await useCase.execute(new UserQuery("How many orders did the company get?", "3"));
    await useCase.execute(new UserQuery("How many orders did the company get?", "ADMIN", "ADMIN"));

    const [manager, admin] = callsFor("answer");
    expect(manager!.system).toContain("only covers the portfolio");
    expect(admin!.system).not.toContain("only covers the portfolio");
  });

  it("ignores a plan that names a worker that does not exist", async () => {
    replies.plan = JSON.stringify([{ worker: "SEND_EMAIL", depends_on: null, task: "?" }]);

    await expect(useCase.execute(new UserQuery("Who buys less?", "3"))).resolves.toMatchObject({ answer: "Answer" });
  });
});
