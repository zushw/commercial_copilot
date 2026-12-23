export type LlmTask = 'plan' | 'sql' | 'insights' | 'answer';

export interface LlmRequest {
    task: LlmTask;
    /** Instructions written by the application. */
    system: string;
    /** The question and the data: content the application does not control. */
    user: string;
    /** From 0 (repeatable) to 1. A provider may not support it and ignore it. */
    temperature?: number;
}

/** The only thing a model provider has to do: receive the messages and return text. */
export interface LlmPort {
    complete(request: LlmRequest): Promise<string>;
}
