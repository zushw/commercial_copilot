import { LlmPort, LlmRequest } from "../../../core/application/ports/out/LlmPort";

/** Limit reached, provider error or no connection. A bad request would fail the same way on the next model. */
const unavailable = (error: unknown) => {
    const status = (error as { status?: number }).status;
    return status === 429 || (status !== undefined && status >= 500) || (error as Error).name === 'APIConnectionError'
        || (error as Error).constructor?.name === 'APIConnectionError';
};

/** Tries the models in order, moving on only when one is unavailable, never because of what it answered. */
export class FallbackLlm implements LlmPort {
    constructor(private readonly models: { name: string; llm: LlmPort }[]) {}

    async complete(request: LlmRequest): Promise<string> {
        let failure: unknown;
        for (const { name, llm } of this.models) {
            try {
                return await llm.complete(request);
            } catch (error) {
                if (!unavailable(error)) throw error;
                failure = error;
                console.warn(`[FallbackLlm] ${name} is unavailable (${(error as { status?: number }).status ?? 'no connection'}).`);
            }
        }
        throw failure;
    }
}
