import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { E5Embedder, EMBEDDING_MODEL } from '../adapters/out/ai/E5Embedder';
import { PostgresKnowledgeRepository } from '../adapters/out/persistence/PostgresKnowledgeRepository';
import { measure, Metrics } from '../core/application/services/retrievalMetrics';
import { ASKERS, CHUNKINGS, index, managerOfCustomer, METHODS, questions, run } from './retrieval';
import { CHOSEN } from '../core/application/services/DocumentSearch';

// Indexes the documents both ways, compares the searches and writes docs/medicao-busca.md.
const local = (role: string) => `postgresql://${role}:${role}@localhost:5434/copilot`;

const percent = (value: number) => `${Math.round(value * 100)}%`;
const row = (name: string, m: Metrics) => `| ${name} | ${percent(m.hitAt5)} | ${percent(m.hitAt1)} | ${m.mrr.toFixed(2)} |`;
const header = '| Forma | Certo entre os 5 | Certo em primeiro | Posição (MRR) |\n|---|---|---|---|';
const NAMES = { section: 'por seção', fixed: 'por tamanho fixo', meaning: 'por sentido', words: 'por palavra', hybrid: 'combinada' };

async function main() {
    const repository = new PostgresKnowledgeRepository(
        process.env.DATABASE_URL_EVAL || local('copilot_reader'),
        process.env.INDEXER_DATABASE_URL || local('copilot_indexer')
    );
    const embedder = new E5Embedder();

    const sizes: Record<string, number> = {};
    for (const chunking of CHUNKINGS) sizes[chunking] = await index(repository, embedder, chunking);

    const all = questions();
    const tuning = all.filter(q => q.group === 'escolha');

    const table = [];
    for (const chunking of CHUNKINGS) {
        for (const method of METHODS) {
            table.push({ chunking, method, metrics: measure(await run(repository, embedder, chunking, method, tuning)) });
        }
    }
    const chosen = table.find(t => t.chunking === CHOSEN.chunking && t.method === CHOSEN.method)!;

    const final = await run(repository, embedder, CHOSEN.chunking, CHOSEN.method, all.filter(q => q.group === 'final'));
    // Failures are listed for the "escolha" group only: looking at the others would spend them.
    const shown = (await run(repository, embedder, CHOSEN.chunking, CHOSEN.method, tuning)).filter(r => r.expected.length > 0);
    const right = (r: (typeof shown)[number], refs: string[] | undefined) => refs?.some(x => r.expected.includes(x)) ?? false;
    // The report measures the first 5, though the application sends more.
    const missed = shown.filter(r => !r.returned.slice(0, 5).some(refs => right(r, refs)));
    const notFirst = shown.filter(r => !missed.includes(r) && !right(r, r.returned[0]));
    const best = Math.max(...table.map(t => t.metrics.mrr));

    const everything = await run(repository, embedder, CHOSEN.chunking, CHOSEN.method, all);
    const leaks = everything.flatMap(r => r.customers.filter(c => c !== null && managerOfCustomer(c) !== ASKERS[r.question.asker].managerId)).length;

    const report = `# Medição da busca

Gerado por \`npm run evaluate\`. Modelo: \`${EMBEDDING_MODEL}\` (versão compacta).
Trechos: ${sizes.section} por seção, ${sizes.fixed} por tamanho fixo.

## Comparação (grupo "escolha", ${chosen.metrics.questions} perguntas com resposta)

${header}
${table.map(t => row(`${NAMES[t.chunking]}, busca ${NAMES[t.method]}`, t.metrics)).join('\n')}

**Em uso:** ${NAMES[CHOSEN.chunking]}, busca ${NAMES[CHOSEN.method]}. ${chosen.metrics.mrr >= best - 0.005
        ? 'É a melhor posição média da tabela. Quando há empate, fica o corte por seção, que é mais simples e permite citar uma seção só.'
        : `**Atenção:** há uma forma com posição média melhor (${best.toFixed(2)}).`}

## Conferência no grupo guardado ("final", ${measure(final).questions} perguntas com resposta)

${header}
${row('em uso', measure(final))}

## Onde a forma em uso falha (grupo "escolha")

Fora dos 5 primeiros:
${missed.map(r => `- ${r.question.id}: ${r.question.question}`).join('\n') || '- nenhuma'}

Entre os 5, mas não em primeiro:
${notFirst.map(r => `- ${r.question.id}: ${r.question.question}`).join('\n') || '- nenhuma'}

## Permissão

Nas ${all.length} perguntas, a busca devolveu ${leaks} trechos de cliente de outra carteira.

## Cuidado ao ler

Com tão poucas perguntas, uma única resposta muda o resultado em vários pontos: diferenças pequenas não provam que uma forma é melhor. As perguntas sem resposta não entram nas contas; a busca sempre devolve alguma coisa, e saber dizer "não sei" é da etapa 6.
`;
    writeFileSync(join(__dirname, '../../../docs/medicao-busca.md'), report);
    console.log(report);
    await repository.close();
}

main().catch(error => {
    console.error(error);
    process.exit(1);
});
