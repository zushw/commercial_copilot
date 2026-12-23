import { readFileSync } from "node:fs";
import { join } from "node:path";
import { loadDocuments, loadQuestions } from "./loadKnowledge";

// Keeps the answer key of the question set honest while documents and questions are edited.
const api = join(__dirname, "../../../..");
const documents = loadDocuments(join(api, "knowledge"));
const questions = loadQuestions(join(api, "knowledge"));
const sections = new Map(documents.flatMap(document => document.sections.map(s => [s.ref, document] as const)));

const seed = readFileSync(join(api, "db/init/02-seed.sql"), "utf8");
const customerRows = seed.split("INSERT INTO customers")[1]!.split(/;\r?\n/)[0]!;
const managerOf = new Map(
  [...customerRows.matchAll(/^\((\d+), (\d+), '/gm)].map(([, customer, manager]) => [Number(customer), Number(manager)])
);
const PORTFOLIO = { carla: 3, ana: 1 };

describe("knowledge base", () => {
  it("has sections with text, each with its own reference", () => {
    const all = documents.flatMap(document => document.sections);

    expect(all.length).toBe(sections.size);
    expect(all.filter(section => !section.text)).toEqual([]);
  });

  it("ties each visit note to an existing customer whose name it carries", () => {
    const notes = documents.filter(document => document.customerId !== null);

    for (const note of notes) {
      const name = note.title.replace(/^Visitas (ao|à) /, "");
      expect(customerRows).toMatch(new RegExp(`\\(${note.customerId}, \\d+, '${name}'`));
    }
  });

  it("has questions with unique ids in the two groups", () => {
    expect(new Set(questions.map(q => q.id)).size).toBe(questions.length);
    expect(new Set(questions.map(q => q.group))).toEqual(new Set(["escolha", "final"]));
    expect(questions.every(q => q.asker in PORTFOLIO && q.question && q.answer)).toBe(true);
  });

  it.each(questions)("question $id expects sections that exist and that $asker may see", ({ asker, expected }) => {
    for (const ref of expected) {
      const document = sections.get(ref);
      expect(document).toBeDefined();
      if (document!.customerId !== null) expect(managerOf.get(document!.customerId)).toBe(PORTFOLIO[asker]);
    }
  });
});
