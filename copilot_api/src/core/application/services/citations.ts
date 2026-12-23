import { Source } from "../../domain/entities/CopilotResponse";
import { Passage } from "../ports/out/KnowledgePorts";

/**
 * The model cites passages by number, as in [2] or [1, 3]. The names come from here, so it cannot
 * invent a source: a number that was not given to it is removed from the answer.
 */
export function resolveCitations(answer: string, passages: Passage[]): { answer: string; sources: Source[] } {
    const cited = new Set<number>();
    // Some models write 【2】 or 【2†L1-L3】 instead of [2].
    const normalized = answer.replace(/【(\d+(?: *, *\d+)*)(?:†[^】]*)?】/g, '[$1]');
    // The data is not a citable source, though the model sometimes marks it as one.
    const text = normalized.replace(/ ?\[(?:Data|Insights)\b[^\]]*\]/gi, '').replace(/ ?\[(\d+(?: *, *\d+)*)\]/g, (match, list: string) => {
        const valid = list.split(',').map(Number).filter(n => n >= 1 && n <= passages.length);
        valid.forEach(n => cited.add(n));
        return valid.length ? `${match.startsWith(' ') ? ' ' : ''}[${valid.join(', ')}]` : '';
    });

    const sources = [...cited].sort((a, b) => a - b).map(number => {
        const { title, refs, similarity } = passages[number - 1]!;
        return { number, title, ref: refs.join(', '), similarity };
    });

    return { answer: text, sources };
}
