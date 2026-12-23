import { Viewer } from "../../../domain/entities/Viewer";

export interface EmbedderPort {
    /** One vector per text stored in the index. */
    embedPassages(texts: string[]): Promise<number[][]>;
    /** The vector of a question. */
    embedQuestion(text: string): Promise<number[]>;
}

export type Chunking = 'section' | 'fixed';
export type SearchMethod = 'meaning' | 'words' | 'hybrid';

export interface Chunk {
    title: string;
    customerId: number | null;
    /** Document sections contained in the passage. */
    refs: string[];
    content: string;
}

export interface Passage extends Chunk {
    /** Cosine similarity between the question and the passage. It orders meaning, it does not prove relevance. */
    similarity: number;
}

export interface KnowledgeRepository {
    replaceAll(chunking: Chunking, chunks: (Chunk & { embedding: number[] })[]): Promise<void>;
    /** Best passages first, among those this viewer is allowed to read. */
    search(viewer: Viewer, request: {
        chunking: Chunking;
        method: SearchMethod;
        question: string;
        embedding: number[];
        limit: number;
    }): Promise<Passage[]>;
}
