import { MessageBrokerPort } from "../../../core/application/ports/out/MessageBrokerPort";
import { DatabasePort } from "../../../core/application/ports/out/DatabasePort";
import { AssistantPort } from "../../../core/application/ports/out/AssistantPort";

export class CopilotWorkers {
    constructor (
        private broker: MessageBrokerPort,
        private dbPort: DatabasePort,
        private assistant: AssistantPort
    ) {}

    public startListening(): void {
        console.log("Workers are starting to listen to queues...");

        this.broker.subscribe('WORKER:SQL_GEN', async ({ question, managerId, role }, progress) => {
            console.log(`[Worker:SQL_GEN] Processing data extraction for: "${question}"`);
            progress({ step: 'sql', status: 'Starting data interpretation...' });
            const schema = await this.dbPort.getSchemaDefinition();
            progress({ step: 'sql', status: 'Generating SQL query...' });
            const sqlQuery = await this.assistant.generateSql(question, schema, { managerId, role });
            progress({ step: 'sql', status: 'Accessing database...' });
            const data = await this.dbPort.executeReadQuery(sqlQuery, { managerId, role });
            return { sqlQuery, data };
        });

        this.broker.subscribe('WORKER:INSIGHT', async ({ question, data }, progress) => {
            console.log(`[Worker:INSIGHT] Generationg insights for data size: ${data.length}`);
            progress({ step: 'insight', status: `Analyzing  ${data.length} records to generate strategic insights...` });
            const insight = await this.assistant.generateInsights(question, data)
            return insight;
        });

        this.broker.subscribe('WORKER:ANSWER_COMPOSITION', async ({ question, data, insights, managerId, role }, progress) => {
            console.log(`[Worker:ANSWER_COMPOSITION] Crafting final human response...`);
            progress({ step: 'answer', status: 'Synthesizing the final answer...' });
            const answer = await this.assistant.generateFinalAnswer(question, data, insights, { managerId, role });
            return answer;
        });
    }
}