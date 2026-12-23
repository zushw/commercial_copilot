import { Viewer } from "../../domain/entities/Viewer";
import { ExecutionPlan } from "../dtos/ExecutionPlanDto";
import { AssistantPort } from "../ports/out/AssistantPort";
import { LlmPort } from "../ports/out/LlmPort";

const WORKERS = ['SQL_GEN', 'INSIGHT', 'ANSWER_COMPOSITION'];

const FALLBACK_PLAN: ExecutionPlan = [
    { worker: 'SQL_GEN', depends_on: null, task: 'Extract data' },
    { worker: 'ANSWER_COMPOSITION', depends_on: 'SQL_GEN', task: 'Formulate final answer' }
];

/** All the prompts live here, so every provider receives exactly the same text. */
export class CopilotAssistant implements AssistantPort {
    constructor(private readonly llm: LlmPort) {}

    async generateExecutionPlan(question: string): Promise<ExecutionPlan> {
        const text = await this.llm.complete({
            task: 'plan',
            temperature: 0,
            system: `You are the orchestrator of a copilot for the portfolio managers of a food wholesaler.
Analyze the user's question and create an execution plan using these workers:
- "SQL_GEN": extracts data. ONLY use it if the user asks for specific rows, numbers, lists of names or metrics from their database (e.g. "Who are my top 5?", "How many orders?").
- "INSIGHT": analyzes data. ONLY use it if SQL_GEN is also in the plan.
- "ANSWER_COMPOSITION": always required, as the final step.

Routing rules:
1. For general business advice, negotiation strategies, concepts or "how-to" questions, DO NOT use "SQL_GEN".
2. Words like "client", "orders" or "sales" do not by themselves mean you need SQL. Only use it to extract specific values.
3. When rule 1 or 2 applies, the plan MUST contain only "ANSWER_COMPOSITION" (depends_on: null).

Respond ONLY with a JSON array with this structure:
[{ "worker": "WORKER_NAME", "depends_on": null | "OTHER_WORKER_NAME", "task": "what to do" }]`,
            user: question
        });

        return this.parsePlan(text);
    }

    async generateSql(question: string, schema: string, viewer: Viewer): Promise<string> {
        // These lines only help the query be right. The permission is enforced by the database.
        const access = viewer.role === 'ADMIN'
            ? 'The user is an administrator and may see the data of every manager.'
            : `The user is the manager with id ${viewer.managerId} and only sees their own data:
filter customers.manager_id = ${viewer.managerId}, joining with customers when querying orders or order items.
Products are shared and need no filter.`;

        const text = await this.llm.complete({
            task: 'sql',
            temperature: 0,
            system: `You are an expert PostgreSQL developer. Given this database schema:
${schema}

Translate the user's question into one read-only SELECT query.

${access}

Never invent columns: only use the tables and columns of the schema, without a schema prefix.

Return ONLY the SQL, with no markdown and no explanation.`,
            user: question
        });

        return this.stripFences(text);
    }

    async generateInsights(question: string, data: any[]): Promise<string[]> {
        if (!data || data.length === 0) return ['No data available to generate insights.'];

        const text = await this.llm.complete({
            task: 'insights',
            temperature: 0.7,
            system: `You are a sales portfolio analyst. Analyze the query result in relation to the user's question.
Write exactly 3 actionable and concise business insights, in the language of the question.
Format them as a single list separated by the '|' character, with no numbers or bullets.`,
            user: `Question: ${question}\nData: ${JSON.stringify(data).substring(0, 3000)}`
        });

        return text.split('|').map(insight => insight.trim()).filter(insight => insight.length > 0);
    }

    async generateFinalAnswer(question: string, data: any[], insights: string[], viewer: Viewer): Promise<string> {
        // Without this, "no rows for another manager" is told to the user as "that manager has no customers".
        const scope = viewer.role === 'ADMIN'
            ? 'The data may cover every manager.'
            : `The data only covers the portfolio of the manager who is asking. Never present it as the whole
company or as another manager's data: if the question asks for that, say you only have access to their own portfolio.`;

        return this.llm.complete({
            task: 'answer',
            temperature: 0.5,
            system: `You are a commercial copilot for portfolio managers.
Using the question, the data and the insights, write a clear, professional and direct answer, in the language of the question.
Amounts are in Brazilian reais (R$).
${scope}
Do not mention databases or SQL. Speak directly to the portfolio manager.`,
            user: `Question: ${question}\nData: ${JSON.stringify(data || []).substring(0, 1500)}\nInsights: ${(insights || []).join(', ')}`
        });
    }

    private parsePlan(text: string): ExecutionPlan {
        try {
            const plan = JSON.parse(this.stripFences(text));
            // A task for a worker that does not exist would never be answered.
            if (Array.isArray(plan) && plan.length > 0 && plan.every(task => WORKERS.includes(task?.worker))) {
                return plan;
            }
        } catch {
            // handled below
        }
        console.error('[CopilotAssistant] Invalid execution plan:', text);
        return FALLBACK_PLAN;
    }

    private stripFences(text: string): string {
        return text.replace(/```(sql|json)?/gi, '').trim();
    }
}
