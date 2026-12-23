import 'dotenv/config';
import { join } from 'node:path';
import { E5Embedder } from '../adapters/out/ai/E5Embedder';
import { loadDocuments } from '../adapters/out/knowledge/loadKnowledge';
import { PostgresKnowledgeRepository } from '../adapters/out/persistence/PostgresKnowledgeRepository';
import { indexDocuments } from '../core/application/services/DocumentSearch';

// Prepares the documents for search. Runs before the application, with the only role allowed to write them.
async function main() {
    const url = process.env.INDEXER_DATABASE_URL;
    if (!url) throw new Error('INDEXER_DATABASE_URL is required.');

    const repository = new PostgresKnowledgeRepository(url, url);
    const count = await indexDocuments(loadDocuments(join(__dirname, '../../knowledge')), new E5Embedder(), repository);
    console.log(`Indexed ${count} passages.`);
    await repository.close();
}

main().catch(error => {
    console.error('Failed to index the documents:', error);
    process.exit(1);
});
