import { AsyncLocalStorage } from "node:async_hooks";

// Which models answered one question. With fallback models, an answer is only comparable if this is known.
const usage = new AsyncLocalStorage<Set<string>>();

export function recordModel(name: string): void {
    usage.getStore()?.add(name);
}

export async function trackModels<T>(work: () => Promise<T>): Promise<{ result: T; models: string[] }> {
    const used = new Set<string>();
    const result = await usage.run(used, work);
    return { result, models: [...used] };
}
