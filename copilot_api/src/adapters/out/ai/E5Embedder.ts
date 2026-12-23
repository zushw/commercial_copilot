import { join } from 'node:path';
import { env, FeatureExtractionPipeline, pipeline } from '@huggingface/transformers';
import { EmbedderPort } from '../../../core/application/ports/out/KnowledgePorts';

export const EMBEDDING_MODEL = 'Xenova/multilingual-e5-small';

/** Runs on this machine. The model (about 120 MB) is downloaded once into .models/. */
export class E5Embedder implements EmbedderPort {
    private extractor: Promise<FeatureExtractionPipeline> | undefined;

    private load() {
        env.cacheDir = join(__dirname, '../../../../.models');
        this.extractor ??= pipeline('feature-extraction', EMBEDDING_MODEL, { dtype: 'q8' });
        return this.extractor;
    }

    private async embed(texts: string[]): Promise<number[][]> {
        const extractor = await this.load();
        const output = await extractor(texts, { pooling: 'mean', normalize: true });
        return output.tolist();
    }

    // The model was trained with these prefixes and gets worse without them.
    embedPassages(texts: string[]): Promise<number[][]> {
        return this.embed(texts.map(text => `passage: ${text}`));
    }

    async embedQuestion(text: string): Promise<number[]> {
        return (await this.embed([`query: ${text}`]))[0]!;
    }
}
