import Groq from "groq-sdk";
import { LlmPort, LlmRequest } from "../../../core/application/ports/out/LlmPort";
import { recordModel } from "../../../core/application/services/modelUsage";

export class GroqAdapter implements LlmPort {
    private groq: Groq;

    /** maxRetries: 0 when another model can take over, so it does not wait for this one. */
    constructor(apiKey: string, private readonly model = 'openai/gpt-oss-120b', maxRetries = 2) {
        this.groq = new Groq({ apiKey, maxRetries });
    }

    async complete({ system, user, temperature }: LlmRequest): Promise<string> {
        const completion = await this.groq.chat.completions.create({
            model: this.model,
            messages: [
                { role: 'system', content: system },
                { role: 'user', content: user }
            ],
            ...(temperature !== undefined && { temperature }),
            // Keeps the reasoning short, which saves the daily token limit.
            ...(this.model.startsWith('openai/gpt-oss') && { reasoning_effort: 'low' as const })
        });

        // Some models send their reasoning inside the text.
        const text = completion.choices[0]?.message?.content?.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
        if (!text) throw new Error('The model returned no text.');
        recordModel(this.model);
        return text;
    }
}
