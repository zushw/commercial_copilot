import { ProcessCopilotQueryUseCase } from "./ProcessCopilotQueryUseCase";
import { UserQuery } from "../../domain/entities/UserQuery";
import { AssistantPort } from "../ports/out/AssistantPort";
import { CachePort } from "../ports/out/CachePort";
import { DatabasePort } from "../ports/out/DatabasePort";

describe("ProcessCopilotQueryUseCase", () => {
  let assistant: jest.Mocked<AssistantPort>;
  let database: jest.Mocked<DatabasePort>;
  let cache: jest.Mocked<CachePort>;
  let useCase: ProcessCopilotQueryUseCase;

  const ask = (question = "Who are my best customers?", managerId = "3") =>
    useCase.execute(new UserQuery(question, managerId));

  beforeEach(() => {
    jest.spyOn(console, "warn").mockImplementation(() => {});
    assistant = {
      generateExecutionPlan: jest.fn().mockResolvedValue({ needsData: true, needsDocuments: false, needsInsights: true, onlyOwnPortfolio: true }),
      generateSql: jest.fn().mockResolvedValue("SELECT 1"),
      generateInsights: jest.fn().mockResolvedValue(["insight"]),
      generateFinalAnswer: jest.fn().mockResolvedValue("answer"),
    };
    database = {
      getSchemaDefinition: jest.fn().mockResolvedValue("schema"),
      executeReadQuery: jest.fn().mockResolvedValue([{ id: 1 }]),
    };
    cache = { get: jest.fn().mockResolvedValue(null), set: jest.fn() };
    useCase = new ProcessCopilotQueryUseCase(assistant, database, { search: async () => [] }, cache);
  });

  afterEach(() => jest.restoreAllMocks());

  it("queries, analyzes and answers when the plan needs data and insights", async () => {
    const response = await ask();

    expect(database.executeReadQuery).toHaveBeenCalledWith("SELECT 1", { managerId: "3", role: "PORTFOLIO_MANAGER" });
    expect(assistant.generateFinalAnswer).toHaveBeenCalledWith(expect.any(String), [{ id: 1 }], ["insight"], [], expect.anything());
    expect(response).toMatchObject({ answer: "answer", insights: ["insight"], generatedSql: "SELECT 1" });
  });

  it("does not analyze when the plan only needs data", async () => {
    assistant.generateExecutionPlan.mockResolvedValue({ needsData: true, needsDocuments: false, needsInsights: false, onlyOwnPortfolio: true });

    await ask();

    expect(assistant.generateInsights).not.toHaveBeenCalled();
  });

  it("does not touch the database for a general question", async () => {
    assistant.generateExecutionPlan.mockResolvedValue({ needsData: false, needsDocuments: true, needsInsights: false, onlyOwnPortfolio: true });

    const response = await ask();

    expect(database.executeReadQuery).not.toHaveBeenCalled();
    expect(response.generatedSql).toBe("");
  });

  it("returns the cached response without calling the model", async () => {
    cache.get.mockResolvedValue(JSON.stringify({ answer: "cached", insights: ["old"], generatedSql: "SELECT 2" }));

    await expect(ask()).resolves.toMatchObject({ answer: "cached", insights: ["old"] });
    expect(assistant.generateExecutionPlan).not.toHaveBeenCalled();
    expect(cache.set).not.toHaveBeenCalled();
  });

  it("ignores a cached value that is not valid JSON", async () => {
    cache.get.mockResolvedValue("INVALID_JSON");

    await expect(ask()).resolves.toMatchObject({ answer: "answer" });
  });

  it("keeps each viewer's cache apart", async () => {
    await ask("Same question", "1");
    await ask("Same question", "3");

    const [first, second] = cache.set.mock.calls.map(([key]) => key);
    expect(first).not.toBe(second);
  });

  it("answers even if the cache cannot be written", async () => {
    cache.set.mockRejectedValue(new Error("Redis write failed"));

    await expect(ask()).resolves.toMatchObject({ answer: "answer" });
  });

  it.each(["generateExecutionPlan", "generateFinalAnswer"] as const)("does not cache when %s fails", async method => {
    assistant[method].mockRejectedValue(new Error("model unavailable"));

    await expect(ask()).rejects.toThrow("model unavailable");
    expect(cache.set).not.toHaveBeenCalled();
  });

  it("rejects an empty question", async () => {
    await expect(ask("")).rejects.toThrow("Invalid query parameters");
    expect(cache.get).not.toHaveBeenCalled();
  });
});
