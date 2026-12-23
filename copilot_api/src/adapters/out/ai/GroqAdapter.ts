import Groq from "groq-sdk";
import { LlmPort, LlmRequest } from "../../../core/application/ports/out/LlmPort";

export class GroqAdapter implements LlmPort {
    private groq: Groq;

    constructor(apiKey: string, private readonly model = 'openai/gpt-oss-120b') {
        this.groq = new Groq({ apiKey });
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

        const text = completion.choices[0]?.message?.content?.trim();
        if (!text) throw new Error('The model returned no text.');
        return text;
    }
}
