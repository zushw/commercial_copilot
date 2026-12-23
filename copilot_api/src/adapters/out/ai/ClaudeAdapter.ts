import Anthropic from "@anthropic-ai/sdk";
import { LlmPort, LlmRequest } from "../../../core/application/ports/out/LlmPort";

export class ClaudeAdapter implements LlmPort {
    private client: Anthropic;

    constructor(apiKey: string, private readonly model = 'claude-haiku-5-5') {
        this.client = new Anthropic({ apiKey });
    }

    // Temperature is not sent: the current Claude models reject it.
    async complete({ system, user }: LlmRequest): Promise<string> {
        const message = await this.client.messages.create({
            model: this.model,
            max_tokens: 16000,
            output_config: { effort: 'low' },
            system,
            messages: [{ role: 'user', content: user }]
        });

        if (message.stop_reason !== 'end_turn') {
            throw new Error(`The model did not finish the answer (${message.stop_reason}).`);
        }

        // The response may start with thinking blocks; only the text blocks are the answer.
        const text = message.content
            .flatMap(block => (block.type === 'text' ? [block.text] : []))
            .join('')
            .trim();
        if (!text) throw new Error('The model returned no text.');
        return text;
    }
}
