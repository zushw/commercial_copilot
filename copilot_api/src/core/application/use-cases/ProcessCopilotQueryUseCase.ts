import { UserQuery } from "../../domain/entities/UserQuery";
import { CopilotResponse } from "../../domain/entities/CopilotResponse";
import { Viewer } from "../../domain/entities/Viewer";
import { AssistantPort } from "../ports/out/AssistantPort";
import { CachePort } from "../ports/out/CachePort";
import { DatabasePort } from "../ports/out/DatabasePort";
import { resolveCitations } from "../services/citations";
import { DocumentSearch } from "../services/DocumentSearch";
import { trackModels } from "../services/modelUsage";

export const PORTFOLIO_MARK = 'Alcance: apenas a sua carteira.';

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
        const { result, models } = await trackModels(() => this.answer(query, onProgress));
        return result.fromCache ? result.response : this.remember(result.key, result.response.answeredBy(models));
    }

    private async answer(query: UserQuery, onProgress: (progress: Progress) => void) {
        const startTime = Date.now();

        if (!query.isValid()) throw new Error('Invalid query parameters');

        const normalizedQuestion = query.question.toLowerCase().trim().replace(/\s+/g, ' ');
        const cacheKey = `copilot:query:v2:${query.portfolioManagerId}:${Buffer.from(normalizedQuestion).toString('base64')}`;

        const cachedData = await this.cachePort.get(cacheKey);
        if (cachedData) {
            try {
                const parsed = JSON.parse(cachedData);
                onProgress({ step: 'cache', status: 'Response retrieved from cache instantly!' });
                const response = new CopilotResponse(
                    parsed.answer, parsed.insights, parsed.generatedSql, Date.now() - startTime, parsed.sources, parsed.models);
                return { response, key: cacheKey, fromCache: true };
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
        // A manager's answer is marked unless the question was clearly about their own work: forgetting the
        // mark would let a portfolio's numbers pass for the company's.
        const mayMislead = viewer.role !== 'ADMIN' && plan.onlyOwnPortfolio !== true;
        // The model also has to know, or it calls the portfolio's numbers the company's right above the mark.
        const question = mayMislead && plan.needsData
            ? `${query.question}\n(Sobre clientes e pedidos, os dados abaixo são somente da minha carteira: nunca os apresente como da empresa toda ou de outros gerentes.)`
            : query.question;
        const text = await this.assistant.generateFinalAnswer(question, data, insights, passages, viewer);
        const resolved = resolveCitations(text, passages);
        // Policies and product sheets are the same for everyone; orders and visit notes are not.
        const restricted = plan.needsData || resolved.sources.some(source => passages[source.number - 1]!.customerId !== null);
        const answer = mayMislead && restricted ? `${resolved.answer}\n\n${PORTFOLIO_MARK}` : resolved.answer;
        const { sources } = resolved;

        const response = new CopilotResponse(answer, insights, sqlQuery, Date.now() - startTime, sources);

        return { response, key: cacheKey, fromCache: false };
    }

    private async remember(key: string, response: CopilotResponse): Promise<CopilotResponse> {
        try {
            await this.cachePort.set(key, JSON.stringify(response), 3600);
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
