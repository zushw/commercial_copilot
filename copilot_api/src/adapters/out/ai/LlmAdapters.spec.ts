import { ClaudeAdapter } from "./ClaudeAdapter";
import { FakeLlmAdapter } from "./FakeLlmAdapter";
import { GroqAdapter } from "./GroqAdapter";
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

describe("createLlm", () => {
  it("chooses the provider from the environment", () => {
    expect(createLlm({ GROQ_API_KEY: "key" })).toBeInstanceOf(GroqAdapter);
    expect(createLlm({ LLM_PROVIDER: "claude", ANTHROPIC_API_KEY: "key" })).toBeInstanceOf(ClaudeAdapter);
    expect(createLlm({ LLM_PROVIDER: "fake" })).toBeInstanceOf(FakeLlmAdapter);
  });

  it("fails at startup on a missing key or unknown provider", () => {
    expect(() => createLlm({})).toThrow("GROQ_API_KEY is required");
    expect(() => createLlm({ LLM_PROVIDER: "other" })).toThrow("Unknown LLM_PROVIDER");
  });
});
