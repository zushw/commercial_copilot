import { LlmPort } from "../../../core/application/ports/out/LlmPort";
import { ClaudeAdapter } from "./ClaudeAdapter";
import { FakeLlmAdapter } from "./FakeLlmAdapter";
import { FallbackLlm } from "./FallbackLlm";
import { GroqAdapter } from "./GroqAdapter";

// In order of preference. Each model has its own daily limit on the free plan.
const GROQ_MODELS = 'openai/gpt-oss-120b,qwen/qwen3.8-27b,openai/gpt-oss-20b';

/** One name in GROQ_MODEL uses only that model, as a measurement needs; several form a fallback chain. */
function groq(apiKey: string, list: string): LlmPort {
    const names = list.split(',').map(name => name.trim()).filter(Boolean);
    if (names.length === 1) return new GroqAdapter(apiKey, names[0]);
    return new FallbackLlm(names.map(name => ({ name, llm: new GroqAdapter(apiKey, name, 0) })));
}

/** Chooses the provider from the environment variables. */
export function createLlm(env: NodeJS.ProcessEnv): LlmPort {
    const provider = env.LLM_PROVIDER || 'groq';

    const required = (name: string) => {
        const value = env[name];
        if (!value) throw new Error(`${name} is required when LLM_PROVIDER=${provider}.`);
        return value;
    };

    switch (provider) {
        case 'groq':
            return groq(required('GROQ_API_KEY'), env.GROQ_MODEL || GROQ_MODELS);
        case 'claude':
            return new ClaudeAdapter(required('ANTHROPIC_API_KEY'), env.ANTHROPIC_MODEL || undefined);
        case 'fake':
            return new FakeLlmAdapter();
        default:
            throw new Error(`Unknown LLM_PROVIDER "${provider}". Use groq, claude or fake.`);
    }
}
