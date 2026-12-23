import { Pool } from 'pg';
import { Chunk, Chunking, KnowledgeRepository, Passage, SearchMethod } from '../../../core/application/ports/out/KnowledgePorts';
import { fuse } from '../../../core/application/services/retrievalMetrics';
import { Viewer } from '../../../core/domain/entities/Viewer';
import { asViewer } from './viewerTransaction';

const COLUMNS = 'id, title, customer_id AS "customerId", refs, content';
// How many passages each list contributes to the combined one.
const CANDIDATES = 20;

// Every passage comes with its similarity to the question ($2), also those found by words.
const select = (extra: string) => `SELECT ${COLUMNS}, 1 - (embedding <=> $2::vector) AS similarity FROM chunks${extra}`;
const BY_MEANING = `${select('')} WHERE strategy = $1 ORDER BY embedding <=> $2::vector, id LIMIT $3`;
// Any word of the question may match; passages with more of them rank higher.
const BY_WORDS = `${select(`,
    (SELECT nullif(replace(plainto_tsquery('portuguese', $4)::text, '&', '|'), '')::tsquery AS q) AS words`)}
    WHERE strategy = $1 AND tsv @@ q ORDER BY ts_rank_cd(tsv, q) DESC, id LIMIT $3`;

type Row = Passage & { id: number };

export class PostgresKnowledgeRepository implements KnowledgeRepository {
    private reader: Pool;
    private writer: Pool | undefined;

    /** The writer is only needed by the indexing command. */
    constructor(readerUrl: string, writerUrl?: string) {
        this.reader = new Pool({ connectionString: readerUrl, max: 5 });
        this.writer = writerUrl ? new Pool({ connectionString: writerUrl, max: 1 }) : undefined;
    }

    async replaceAll(chunking: Chunking, chunks: (Chunk & { embedding: number[] })[]): Promise<void> {
        if (!this.writer) throw new Error('This repository is read-only.');

        const client = await this.writer.connect();
        try {
            await client.query('BEGIN');
            await client.query('DELETE FROM chunks WHERE strategy = $1', [chunking]);
            for (const chunk of chunks) {
                await client.query(
                    'INSERT INTO chunks (strategy, title, customer_id, refs, content, embedding) VALUES ($1, $2, $3, $4, $5, $6)',
                    [chunking, chunk.title, chunk.customerId, chunk.refs, chunk.content, JSON.stringify(chunk.embedding)]
                );
            }
            await client.query('COMMIT');
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }

    search(viewer: Viewer, request: {
        chunking: Chunking; method: SearchMethod; question: string; embedding: number[]; limit: number;
    }): Promise<Passage[]> {
        const { chunking, method, question, embedding, limit } = request;
        const vector = JSON.stringify(embedding);

        return asViewer(this.reader, viewer, async client => {
            const meaning = async (size: number): Promise<Row[]> =>
                (await client.query(BY_MEANING, [chunking, vector, size])).rows;
            const words = async (size: number): Promise<Row[]> =>
                (await client.query(BY_WORDS, [chunking, vector, size, question])).rows;

            const rows = method === 'meaning' ? await meaning(limit)
                : method === 'words' ? await words(limit)
                : fuse([await meaning(CANDIDATES), await words(CANDIDATES)], row => row.id, limit);

            return rows.map(({ id: _, ...passage }) => passage);
        });
    }

    async close(): Promise<void> {
        await this.reader.end();
        await this.writer?.end();
    }
}
