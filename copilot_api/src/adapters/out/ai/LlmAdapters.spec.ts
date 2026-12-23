import { ClaudeAdapter } from "./ClaudeAdapter";
import { FakeLlmAdapter } from "./FakeLlmAdapter";
import { FallbackLlm } from "./FallbackLlm";
import { GroqAdapter } from "./GroqAdapter";
import { trackModels } from "../../../core/application/services/modelUsage";
import { createLlm } from "./createLlm";

const claudeCreate = jest.fn();
const groqCreate = jest.fn();

// Both SDKs are simulated: no request leaves the machine.
jest.mock("@anthropic-ai/sdk", () => jest.fn(() => ({ messages: { create: claudeCreate } })));
jest.mock("groq-sdk", () => jest.fn(() => ({ chat: { completions: { create: groqCreate } } })));

const request = { task: "answer" as const, system: "instructions", user: "question", temperature: 0.5 };

describe("ClaudeAdapter", () => {
  it("returns only the text blocks and does not send temperature", async () => {
    claudeCreate.mockResolvedValueOnce({
      stop_reason: "end_turn",
      content: [{ type: "thinking", thinking: "" }, { type: "text", text: "the answer" }],
    });

    await expect(new ClaudeAdapter("key").complete(request)).resolves.toBe("the answer");
    expect(claudeCreate.mock.calls[0][0]).not.toHaveProperty("temperature");
    expect(claudeCreate.mock.calls[0][0]).toMatchObject({ model: "claude-haiku-5-5", system: "instructions" });
  });

  it.each(["refusal", "max_tokens"])("fails when the model stops with %s", async stop_reason => {
    claudeCreate.mockResolvedValueOnce({ stop_reason, content: [{ type: "text", text: "partial" }] });

    await expect(new ClaudeAdapter("key").complete(request)).rejects.toThrow(stop_reason);
  });
});

describe("GroqAdapter", () => {
  it("sends the instructions and the question as separate messages", async () => {
    groqCreate.mockResolvedValueOnce({ choices: [{ message: { content: " the answer " } }] });

    await expect(new GroqAdapter("key").complete(request)).resolves.toBe("the answer");
    expect(groqCreate.mock.calls[0][0].messages).toEqual([
      { role: "system", content: "instructions" },
      { role: "user", content: "question" },
    ]);
  });

  it("fails instead of returning an empty answer", async () => {
    groqCreate.mockResolvedValueOnce({ choices: [] });

    await expect(new GroqAdapter("key").complete(request)).rejects.toThrow("no text");
  });
});

describe("fallback between Groq models", () => {
  const llm = () => createLlm({ GROQ_API_KEY: "key", GROQ_MODEL: "first, second" });
  const failWith = (status: number) => Object.assign(new Error(`status ${status}`), { status });
  const reply = (content: string) => ({ choices: [{ message: { content } }] });

  beforeEach(() => {
    groqCreate.mockReset();
    jest.spyOn(console, "warn").mockImplementation(() => {});
  });

  it.each([429, 503])("moves to the next model on status %s and records who answered", async status => {
    groqCreate.mockRejectedValueOnce(failWith(status)).mockResolvedValueOnce(reply("<think>hm</think>the answer"));

    const { result, models } = await trackModels(() => llm().complete(request));

    expect(result).toBe("the answer");
    expect(models).toEqual(["second"]);
    expect(groqCreate.mock.calls.map(([body]) => body.model)).toEqual(["first", "second"]);
  });

  it("does not try another model when the request itself is wrong", async () => {
    groqCreate.mockRejectedValueOnce(failWith(400));

    await expect(llm().complete(request)).rejects.toThrow("status 400");
    expect(groqCreate).toHaveBeenCalledTimes(1);
  });

  it("fails when no model is available", async () => {
    groqCreate.mockRejectedValue(failWith(429));

    await expect(llm().complete(request)).rejects.toThrow("status 429");
    expect(groqCreate).toHaveBeenCalledTimes(2);
  });
});

describe("createLlm", () => {
  it("chooses the provider from the environment", () => {
    expect(createLlm({ GROQ_API_KEY: "key" })).toBeInstanceOf(FallbackLlm);
    expect(createLlm({ GROQ_API_KEY: "key", GROQ_MODEL: "one-model" })).toBeInstanceOf(GroqAdapter);
    expect(createLlm({ LLM_PROVIDER: "claude", ANTHROPIC_API_KEY: "key" })).toBeInstanceOf(ClaudeAdapter);
    expect(createLlm({ LLM_PROVIDER: "fake" })).toBeInstanceOf(FakeLlmAdapter);
  });

  it("fails at startup on a missing key or unknown provider", () => {
    expect(() => createLlm({})).toThrow("GROQ_API_KEY is required");
    expect(() => createLlm({ LLM_PROVIDER: "other" })).toThrow("Unknown LLM_PROVIDER");
  });
});
