import { UserQuery } from "../../domain/entities/UserQuery";
import { CopilotResponse } from "../../domain/entities/CopilotResponse";
import { Viewer } from "../../domain/entities/Viewer";
import { AssistantPort } from "../ports/out/AssistantPort";
import { CachePort } from "../ports/out/CachePort";
import { DatabasePort } from "../ports/out/DatabasePort";

export interface Progress {
    step: 'cache' | 'plan' | 'sql' | 'insight' | 'answer';
    status: string;
}

export class ProcessCopilotQueryUseCase {
    constructor(
        private readonly assistant: AssistantPort,
        private readonly database: DatabasePort,
        private readonly cachePort: CachePort
    ) {}

    async execute(query: UserQuery, onProgress: (progress: Progress) => void = () => {}): Promise<CopilotResponse> {
        const startTime = Date.now();

        if (!query.isValid()) throw new Error('Invalid query parameters');

        const normalizedQuestion = query.question.toLowerCase().trim().replace(/\s+/g, ' ');
        const cacheKey = `copilot:query:${query.portfolioManagerId}:${Buffer.from(normalizedQuestion).toString('base64')}`;

        const cachedData = await this.cachePort.get(cacheKey);
        if (cachedData) {
            try {
                const parsed = JSON.parse(cachedData);
                onProgress({ step: 'cache', status: 'Response retrieved from cache instantly!' });
                return new CopilotResponse(parsed.answer, parsed.insights, parsed.generatedSql, Date.now() - startTime);
            } catch (error) {
                console.warn('[ProcessCopilotQueryUseCase] Error on cache:', error);
            }
        }

        const viewer: Viewer = { managerId: query.portfolioManagerId, role: query.role };

        onProgress({ step: 'plan', status: 'Analyzing the question intent...' });
        const plan = await this.assistant.generateExecutionPlan(query.question);

        let data: any[] = [];
        let insights: string[] = [];
        let sqlQuery = '';

        if (plan.needsData) {
            onProgress({ step: 'sql', status: 'Generating SQL query...' });
            const schema = await this.database.getSchemaDefinition();
            sqlQuery = await this.assistant.generateSql(query.question, schema, viewer);
            onProgress({ step: 'sql', status: 'Accessing database...' });
            data = await this.database.executeReadQuery(sqlQuery, viewer);

            if (plan.needsInsights) {
                onProgress({ step: 'insight', status: `Analyzing ${data.length} records...` });
                insights = await this.assistant.generateInsights(query.question, data);
            }
        }

        onProgress({ step: 'answer', status: 'Synthesizing the final answer...' });
        const answer = await this.assistant.generateFinalAnswer(query.question, data, insights, viewer);

        const response = new CopilotResponse(answer, insights, sqlQuery, Date.now() - startTime);

        try {
            await this.cachePort.set(cacheKey, JSON.stringify(response), 3600);
        } catch (error) {
            console.warn('[ProcessCopilotQueryUseCase] Failed to write to cache:', error);
        }

        return response;
    }
}
