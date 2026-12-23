import { UserQuery } from "../../domain/entities/UserQuery";
import { CopilotResponse } from "../../domain/entities/CopilotResponse";
import { Viewer } from "../../domain/entities/Viewer";
import { AssistantPort } from "../ports/out/AssistantPort";
import { CachePort } from "../ports/out/CachePort";
import { DatabasePort } from "../ports/out/DatabasePort";
import { resolveCitations } from "../services/citations";
import { DocumentSearch } from "../services/DocumentSearch";

export interface Progress {
    step: 'cache' | 'plan' | 'documents' | 'sql' | 'insight' | 'answer';
    status: string;
}

export class ProcessCopilotQueryUseCase {
    constructor(
        private readonly assistant: AssistantPort,
        private readonly database: DatabasePort,
        private readonly documents: Pick<DocumentSearch, 'search'>,
        private readonly cachePort: CachePort
    ) {}

    async execute(query: UserQuery, onProgress: (progress: Progress) => void = () => {}): Promise<CopilotResponse> {
        const startTime = Date.now();

        if (!query.isValid()) throw new Error('Invalid query parameters');

        const normalizedQuestion = query.question.toLowerCase().trim().replace(/\s+/g, ' ');
        const cacheKey = `copilot:query:v2:${query.portfolioManagerId}:${Buffer.from(normalizedQuestion).toString('base64')}`;

        const cachedData = await this.cachePort.get(cacheKey);
        if (cachedData) {
            try {
                const parsed = JSON.parse(cachedData);
                onProgress({ step: 'cache', status: 'Response retrieved from cache instantly!' });
                return new CopilotResponse(parsed.answer, parsed.insights, parsed.generatedSql, Date.now() - startTime, parsed.sources);
            } catch (error) {
                console.warn('[ProcessCopilotQueryUseCase] Error on cache:', error);
            }
        }

        const viewer: Viewer = { managerId: query.portfolioManagerId, role: query.role };

        onProgress({ step: 'plan', status: 'Analyzing the question intent...' });
        const plan = await this.assistant.generateExecutionPlan(query.question);

        // The two sources do not depend on each other, so they are consulted at the same time.
        const [{ data, insights, sqlQuery }, passages] = await Promise.all([
            plan.needsData
                ? this.consultDatabase(query.question, viewer, plan.needsInsights, onProgress)
                : { data: [], insights: [], sqlQuery: '' },
            plan.needsDocuments ? this.consultDocuments(query.question, viewer, onProgress) : [],
        ]);

        onProgress({ step: 'answer', status: 'Synthesizing the final answer...' });
        const text = await this.assistant.generateFinalAnswer(query.question, data, insights, passages, viewer);
        const { answer, sources } = resolveCitations(text, passages);

        const response = new CopilotResponse(answer, insights, sqlQuery, Date.now() - startTime, sources);

        try {
            await this.cachePort.set(cacheKey, JSON.stringify(response), 3600);
        } catch (error) {
            console.warn('[ProcessCopilotQueryUseCase] Failed to write to cache:', error);
        }

        return response;
    }

    private async consultDatabase(question: string, viewer: Viewer, needsInsights: boolean, onProgress: (progress: Progress) => void) {
        onProgress({ step: 'sql', status: 'Generating SQL query...' });
        const schema = await this.database.getSchemaDefinition();
        const sqlQuery = await this.assistant.generateSql(question, schema, viewer);
        onProgress({ step: 'sql', status: 'Accessing database...' });
        const data = await this.database.executeReadQuery(sqlQuery, viewer);

        let insights: string[] = [];
        if (needsInsights) {
            onProgress({ step: 'insight', status: `Analyzing ${data.length} records...` });
            insights = await this.assistant.generateInsights(question, data);
        }
        return { data, insights, sqlQuery };
    }

    private consultDocuments(question: string, viewer: Viewer, onProgress: (progress: Progress) => void) {
        onProgress({ step: 'documents', status: 'Searching the documents...' });
        return this.documents.search(question, viewer);
    }
}
