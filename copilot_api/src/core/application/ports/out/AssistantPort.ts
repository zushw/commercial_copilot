import { Viewer } from "../../../domain/entities/Viewer";
import { ExecutionPlan } from "../../dtos/ExecutionPlanDto";

/** What the use case and the workers need from the model, independently of the provider. */
export interface AssistantPort {
    generateExecutionPlan(question: string): Promise<ExecutionPlan>;
    generateSql(question: string, schema: string, viewer: Viewer): Promise<string>;
    generateInsights(question: string, data: any[]): Promise<string[]>;
    generateFinalAnswer(question: string, data: any[], insights: string[], viewer: Viewer): Promise<string>;
}
