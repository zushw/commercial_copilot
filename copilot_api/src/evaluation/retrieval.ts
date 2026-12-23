import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadDocuments, loadQuestions, Question } from '../adapters/out/knowledge/loadKnowledge';
import { Chunking, EmbedderPort, KnowledgeRepository, SearchMethod } from '../core/application/ports/out/KnowledgePorts';
import { chunkDocuments } from '../core/application/services/chunking';
import { Outcome } from '../core/application/services/retrievalMetrics';
import { Viewer } from '../core/domain/entities/Viewer';

export const KNOWLEDGE = join(__dirname, '../../knowledge');
export const CHUNKINGS: Chunking[] = ['section', 'fixed'];
export const METHODS: SearchMethod[] = ['meaning', 'words', 'hybrid'];

/** The configuration the application uses, chosen from docs/medicao-busca.md. */
export const CHOSEN = { chunking: 'section', method: 'hybrid' } as const;

export const ASKERS: Record<Question['asker'], Viewer> = {
    carla: { managerId: '3', role: 'PORTFOLIO_MANAGER' },
    ana: { managerId: '1', role: 'PORTFOLIO_MANAGER' },
};

const seed = readFileSync(join(__dirname, '../../db/init/02-seed.sql'), 'utf8');
const rows = seed.split('INSERT INTO customers')[1]!.split(/;\r?\n/)[0]!;
const managers = new Map([...rows.matchAll(/^\((\d+), (\d+), '/gm)].map(([, id, manager]) => [Number(id), manager!]));

/** Read from the sample data, not through the database, so it can check what the database returned. */
export const managerOfCustomer = (customerId: number) => managers.get(customerId);

export const questions = () => loadQuestions(KNOWLEDGE);

export async function index(repository: KnowledgeRepository, embedder: EmbedderPort, chunking: Chunking): Promise<number> {
    const chunks = chunkDocuments(loadDocuments(KNOWLEDGE), chunking);
    const embeddings = await embedder.embedPassages(chunks.map(chunk => chunk.content));
    await repository.replaceAll(chunking, chunks.map((chunk, i) => ({ ...chunk, embedding: embeddings[i]! })));
    return chunks.length;
}

export interface Result extends Outcome {
    question: Question;
    customers: (number | null)[];
}

export async function run(
    repository: KnowledgeRepository, embedder: EmbedderPort, chunking: Chunking, method: SearchMethod, set: Question[]
): Promise<Result[]> {
    const results: Result[] = [];
    for (const question of set) {
        const embedding = await embedder.embedQuestion(question.question);
        const chunks = await repository.search(ASKERS[question.asker], {
            chunking, method, embedding, question: question.question, limit: 5,
        });
        results.push({
            question,
            expected: question.expected,
            returned: chunks.map(chunk => chunk.refs),
            customers: chunks.map(chunk => chunk.customerId),
        });
    }
    return results;
}
