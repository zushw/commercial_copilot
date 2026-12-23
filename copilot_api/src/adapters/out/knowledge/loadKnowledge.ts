import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

export interface Section {
    /** "folder/file#heading": how a passage is referred to. */
    ref: string;
    heading: string;
    text: string;
}

export interface Document {
    title: string;
    /** Set on visit notes: only who serves this customer may see them. */
    customerId: number | null;
    sections: Section[];
}

export interface Question {
    id: number;
    group: 'escolha' | 'final';
    asker: 'carla' | 'ana';
    question: string;
    /** Sections that answer it; empty when the search has nothing to bring. */
    expected: string[];
    answer: string;
}

const slug = (heading: string) =>
    heading.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-');

const read = (path: string) => readFileSync(path, 'utf8').replace(/\r/g, '');

function parseDocument(name: string, content: string): Document {
    const [, header, body] = content.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/) ?? [];
    const title = header?.match(/^title: (.+)$/m)?.[1];
    if (!title || body === undefined) throw new Error(`${name}: missing front matter with a title.`);

    const customerId = header!.match(/^customer_id: (\d+)$/m)?.[1];
    const sections = body.split(/^## /m).slice(1).map(part => {
        const [heading = '', ...lines] = part.split('\n');
        return { ref: `${name}#${slug(heading)}`, heading: heading.trim(), text: lines.join('\n').trim() };
    });

    return { title, customerId: customerId ? Number(customerId) : null, sections };
}

/** The documents of every subfolder, in Markdown with one section per "##" heading. */
export function loadDocuments(root: string): Document[] {
    return readdirSync(root, { recursive: true, encoding: 'utf8' })
        .filter(file => file.endsWith('.md'))
        .map(file => relative(root, join(root, file)).replace(/\\/g, '/'))
        // The question set sits at the root; documents are in subfolders.
        .filter(file => file.includes('/'))
        .sort()
        .map(file => parseDocument(file.replace(/\.md$/, ''), read(join(root, file))));
}

export function loadQuestions(root: string): Question[] {
    return read(join(root, 'perguntas.md'))
        .split('\n')
        .filter(line => /^\| *\d+ *\|/.test(line))
        .map(line => {
            const [id, group, asker, question, expected, answer] = line.split('|').slice(1, -1).map(cell => cell.trim());
            return {
                id: Number(id),
                group: group as Question['group'],
                asker: asker as Question['asker'],
                question: question!,
                expected: expected === 'nenhum' ? [] : expected!.split(',').map(ref => ref.trim()),
                answer: answer!,
            };
        });
}
