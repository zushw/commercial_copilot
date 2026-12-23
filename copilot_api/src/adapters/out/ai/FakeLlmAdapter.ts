import { LlmPort, LlmRequest } from "../../../core/application/ports/out/LlmPort";

/**
 * Fixed replies, without calling any model: to run the whole application with no API key
 * and in automated tests. The SQL is always for the demo manager (id 3).
 */
export class FakeLlmAdapter implements LlmPort {
    async complete({ task, user }: LlmRequest): Promise<string> {
        switch (task) {
            case 'plan':
                return JSON.stringify([
                    { worker: 'SQL_GEN', depends_on: null, task: 'Fetch data' },
                    { worker: 'INSIGHT', depends_on: 'SQL_GEN', task: 'Analyze data' },
                    { worker: 'ANSWER_COMPOSITION', depends_on: 'INSIGHT', task: 'Answer' }
                ]);
            case 'sql':
                return `SELECT c.company, count(o.id) AS orders
                    FROM customers c JOIN orders o ON o.customer_id = c.id
                    WHERE c.manager_id = 3 AND o.status <> 'cancelled'
                    GROUP BY c.company ORDER BY orders DESC, c.company LIMIT 5`;
            case 'insights':
                return 'Fake insight 1|Fake insight 2|Fake insight 3';
            case 'answer':
                return `Fake answer, no model was called.\n${user}`;
        }
    }
}
