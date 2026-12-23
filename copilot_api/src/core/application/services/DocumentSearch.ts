import { Viewer } from "../../domain/entities/Viewer";
import { EmbedderPort, KnowledgeRepository, Passage } from "../ports/out/KnowledgePorts";
import { chunkDocuments, SourceDocument } from "./chunking";

/** The configuration the application uses, chosen from docs/medicao-busca.md. */
export const CHOSEN = { chunking: 'section', method: 'hybrid' } as const;
// How many passages the model reads: see "Etapa 6" in docs/decisoes.md.
export const PASSAGES = 10;

export class DocumentSearch {
    constructor(private readonly embedder: EmbedderPort, private readonly repository: KnowledgeRepository) {}

    /** The best passages for the question among those this viewer may read. */
    async search(question: string, viewer: Viewer): Promise<Passage[]> {
        const embedding = await this.embedder.embedQuestion(question);
        return this.repository.search(viewer, { ...CHOSEN, question, embedding, limit: PASSAGES });
    }
}

export async function indexDocuments(
    documents: SourceDocument[], embedder: EmbedderPort, repository: KnowledgeRepository,
    chunking: 'section' | 'fixed' = CHOSEN.chunking
): Promise<number> {
    const chunks = chunkDocuments(documents, chunking);
    const embeddings = await embedder.embedPassages(chunks.map(chunk => chunk.content));
    await repository.replaceAll(chunking, chunks.map((chunk, i) => ({ ...chunk, embedding: embeddings[i]! })));
    return chunks.length;
}
