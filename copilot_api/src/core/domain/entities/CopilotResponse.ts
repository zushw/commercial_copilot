/** A document passage the answer relies on. "number" is how the answer refers to it. */
export interface Source {
    number: number;
    title: string;
    ref: string;
    similarity: number;
}

export class CopilotResponse {
    constructor(
        public readonly answer: string,
        public readonly insights: string[],
        public readonly generatedSql?: string,
        public readonly executionTimeMs?: number,
        public readonly sources: Source[] = [],
        /** Models that wrote this answer, when the provider reports them. */
        public readonly models: string[] = []
    ) {}

    answeredBy(models: string[]): CopilotResponse {
        return new CopilotResponse(this.answer, this.insights, this.generatedSql, this.executionTimeMs, this.sources, models);
    }
}
