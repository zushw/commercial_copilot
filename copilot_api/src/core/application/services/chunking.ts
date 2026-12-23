import { Chunk, Chunking } from "../ports/out/KnowledgePorts";

export interface SourceDocument {
    title: string;
    customerId: number | null;
    sections: { ref: string; heading: string; text: string }[];
}

export const WINDOW = 400;
export const OVERLAP = 100;

/** One passage per section: respects the subject, with uneven sizes. */
function bySection({ title, customerId, sections }: SourceDocument): Chunk[] {
    return sections.map(section => ({
        title, customerId, refs: [section.ref],
        content: `${title}\n${section.heading}\n${section.text}`,
    }));
}

/** Passages of the same size that repeat the end of the previous one, ignoring section limits. */
function byFixedSize({ title, customerId, sections }: SourceDocument): Chunk[] {
    let body = '';
    const spans = sections.map(section => {
        const start = body.length;
        body += `${section.heading}\n${section.text}\n`;
        return { ref: section.ref, start, end: body.length };
    });

    const chunks: Chunk[] = [];
    for (let start = 0; start < body.length; start += WINDOW - OVERLAP) {
        const end = Math.min(start + WINDOW, body.length);
        // A section counts as contained when at least half of it is in the window.
        const refs = spans
            .filter(span => Math.min(end, span.end) - Math.max(start, span.start) >= (span.end - span.start) / 2)
            .map(span => span.ref);
        chunks.push({ title, customerId, refs, content: `${title}\n${body.slice(start, end).trim()}` });
        if (end === body.length) break;
    }
    return chunks;
}

export function chunkDocuments(documents: SourceDocument[], chunking: Chunking): Chunk[] {
    return documents.flatMap(chunking === 'section' ? bySection : byFixedSize);
}
