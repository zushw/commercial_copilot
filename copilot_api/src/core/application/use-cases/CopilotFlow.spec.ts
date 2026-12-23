import { PORTFOLIO_MARK, ProcessCopilotQueryUseCase } from "./ProcessCopilotQueryUseCase";
import { UserQuery } from "../../domain/entities/UserQuery";
import { CachePort } from "../ports/out/CachePort";
import { DatabasePort } from "../ports/out/DatabasePort";
import { Viewer } from "../../domain/entities/Viewer";
import { LlmPort, LlmRequest } from "../ports/out/LlmPort";
import { CopilotAssistant } from "../services/CopilotAssistant";

// Use case and prompts are the real ones; only the outside world is faked.
describe("Copilot flow", () => {
  const insights = ["Customer A buys less each month"];
  let replies: Record<string, string>;
  let llm: jest.Mocked<LlmPort>;
  let useCase: ProcessCopilotQueryUseCase;
  let database: jest.Mocked<DatabasePort>;
  let search: jest.Mock;
  const passage = { title: "Descontos", customerId: null, refs: ["politicas/descontos#volume"], content: "Acima de R$ 500, 5%.", similarity: 0.9 };

  const callsFor = (task: string) => llm.complete.mock.calls.map(([r]) => r).filter(r => r.task === task);

  beforeEach(() => {
    jest.spyOn(console, "log").mockImplementation(() => {});
    jest.spyOn(console, "error").mockImplementation(() => {});

    replies = {
      plan: JSON.stringify({ needsData: true, needsDocuments: false, needsInsights: true, onlyOwnPortfolio: true }),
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

    search = jest.fn(async () => [passage]);

    useCase = new ProcessCopilotQueryUseCase(new CopilotAssistant(llm), database, { search }, cache);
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

  it("queries the database when the plan is not what was asked for", async () => {
    replies.plan = JSON.stringify([{ worker: "SEND_EMAIL" }]);

    await useCase.execute(new UserQuery("Who buys less?", "3"));

    expect(database.executeReadQuery).toHaveBeenCalled();
    expect(callsFor("insights")).toHaveLength(0);
  });

  const plan = (needsData: boolean, needsDocuments: boolean) =>
    JSON.stringify({ needsData, needsDocuments, needsInsights: false, onlyOwnPortfolio: true });

  it("answers from the documents, as whoever asked, without touching the database", async () => {
    replies.plan = plan(false, true);
    replies.answer = "O desconto é de 5% [1].";

    const response = await useCase.execute(new UserQuery("Qual o desconto?", "3"));

    expect(search).toHaveBeenCalledWith("Qual o desconto?", { managerId: "3", role: "PORTFOLIO_MANAGER" });
    expect(database.executeReadQuery).not.toHaveBeenCalled();
    expect(callsFor("answer")[0]!.user).toContain("[1] Acima de R$ 500, 5%.");
    expect(response.sources).toEqual([{ number: 1, title: "Descontos", ref: "politicas/descontos#volume", similarity: 0.9 }]);
  });

  it("removes a citation of a passage the model was not given", async () => {
    replies.plan = plan(false, true);
    replies.answer = "Vale 5% [1, 7]. E mais 50% [9].";

    const response = await useCase.execute(new UserQuery("Qual o desconto?", "3"));

    expect(response.answer).toBe("Vale 5% [1]. E mais 50%.");
    expect(response.sources.map(source => source.number)).toEqual([1]);
  });

  // gpt-oss on Groq writes citations with these brackets.
  it("understands the other citation styles the models use", async () => {
    replies.plan = plan(false, true);
    replies.answer = "Vale 5%【1】. Confirme【1†L3-L5】.";

    const response = await useCase.execute(new UserQuery("Qual o desconto?", "3"));

    expect(response.answer).toBe("Vale 5%[1]. Confirme[1].");
    expect(response.sources).toHaveLength(1);
  });

  it("removes a mark that points to the data instead of a passage", async () => {
    replies.plan = plan(true, true);
    replies.answer = "São 40 pedidos [Data]. Vale 5% [1].";

    const response = await useCase.execute(new UserQuery("Quantos pedidos?", "3"));

    expect(response.answer).toBe("São 40 pedidos. Vale 5% [1].");
  });

  const open = (needsData: boolean) =>
    JSON.stringify({ needsData, needsDocuments: !needsData, needsInsights: false, onlyOwnPortfolio: false });

  it("marks a manager's answer, not an administrator's, unless the question was about their own work", async () => {
    replies.plan = open(true);

    const manager = await useCase.execute(new UserQuery("Quantos pedidos a empresa teve?", "3"));
    const admin = await useCase.execute(new UserQuery("Quantos pedidos a empresa teve?", "ADMIN", "ADMIN"));

    expect(manager.answer).toBe(`Answer\n\n${PORTFOLIO_MARK}`);
    expect(admin.answer).toBe("Answer");
  });

  it("marks an answer taken from a visit note, and not one taken from a policy", async () => {
    replies.plan = open(false);
    replies.answer = "Vale 5% [1].";

    const policy = await useCase.execute(new UserQuery("Qual o desconto?", "3"));
    search.mockResolvedValue([{ ...passage, customerId: 3 }]);
    const note = await useCase.execute(new UserQuery("O que reclamaram?", "3"));

    expect(policy.answer).toBe("Vale 5% [1].");
    expect(note.answer).toBe(`Vale 5% [1].\n\n${PORTFOLIO_MARK}`);
  });

  it("keeps the sources when the response comes from the cache", async () => {
    replies.plan = plan(false, true);
    replies.answer = "Vale 5% [1].";
    const query = new UserQuery("Qual o desconto?", "3");

    const first = await useCase.execute(query);

    expect((await useCase.execute(query)).sources).toEqual(first.sources);
  });

  it("consults the database and the documents at the same time", async () => {
    replies.plan = plan(true, true);
    let release!: () => void;
    const searched = new Promise<void>(resolve => (release = resolve));
    // The query only finishes after the search starts: one after the other would never end.
    database.executeReadQuery.mockImplementation(async () => (await searched, []));
    search.mockImplementation(async () => (release(), [passage]));

    await useCase.execute(new UserQuery("O que oferecer a quem compra menos?", "3"));

    expect(search).toHaveBeenCalled();
  });

  it("consults the documents when the plan asks for no source at all", async () => {
    replies.plan = plan(false, false);

    await useCase.execute(new UserQuery("Como negociar?", "3"));

    expect(search).toHaveBeenCalled();
  });
});
