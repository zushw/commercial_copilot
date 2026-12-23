export interface Outcome {
    /** Sections that answer the question; empty when there is nothing to find. */
    expected: string[];
    /** Sections of each returned passage, best first. */
    returned: string[][];
}

export interface Metrics {
    questions: number;
    /** Share of questions with a right passage among the first 5, and in first place. */
    hitAt5: number;
    hitAt1: number;
    /** Mean of 1/position of the first right passage: 1 is always first. */
    mrr: number;
}

/** Only questions with something to find count. */
export function measure(outcomes: Outcome[]): Metrics {
    const positions = outcomes
        .filter(outcome => outcome.expected.length > 0)
        .map(({ expected, returned }) => returned.slice(0, 5).findIndex(refs => refs.some(ref => expected.includes(ref))));

    const share = (value: (position: number) => number) =>
        positions.reduce((sum, position) => sum + value(position), 0) / positions.length;

    return {
        questions: positions.length,
        hitAt5: share(position => (position >= 0 ? 1 : 0)),
        hitAt1: share(position => (position === 0 ? 1 : 0)),
        mrr: share(position => (position >= 0 ? 1 / (position + 1) : 0)),
    };
}

/** Reciprocal rank fusion: a passage well placed in both lists goes to the top. */
export function fuse<T>(lists: T[][], key: (item: T) => unknown, limit: number): T[] {
    const scores = new Map<unknown, { item: T; score: number }>();
    for (const list of lists) {
        list.forEach((item, position) => {
            const entry = scores.get(key(item)) ?? { item, score: 0 };
            entry.score += 1 / (60 + position + 1);
            scores.set(key(item), entry);
        });
    }
    return [...scores.values()].sort((a, b) => b.score - a.score).slice(0, limit).map(entry => entry.item);
}
