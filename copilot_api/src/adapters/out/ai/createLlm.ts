import { LlmPort } from "../../../core/application/ports/out/LlmPort";
import { ClaudeAdapter } from "./ClaudeAdapter";
import { FakeLlmAdapter } from "./FakeLlmAdapter";
import { GroqAdapter } from "./GroqAdapter";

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
            return new GroqAdapter(required('GROQ_API_KEY'), env.GROQ_MODEL || undefined);
        case 'claude':
            return new ClaudeAdapter(required('ANTHROPIC_API_KEY'), env.ANTHROPIC_MODEL || undefined);
        case 'fake':
            return new FakeLlmAdapter();
        default:
            throw new Error(`Unknown LLM_PROVIDER "${provider}". Use groq, claude or fake.`);
    }
}
