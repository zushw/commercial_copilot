import { chunkDocuments, OVERLAP, WINDOW } from "./chunking";
import { fuse, measure } from "./retrievalMetrics";

const document = {
  title: "Policy",
  customerId: 7,
  sections: ["a", "b", "c"].map(name => ({ ref: `doc#${name}`, heading: name.toUpperCase(), text: name.repeat(250) })),
};

describe("chunking", () => {
  it("makes one passage per section, with the title", () => {
    const chunks = chunkDocuments([document], "section");

    expect(chunks.map(chunk => chunk.refs)).toEqual([["doc#a"], ["doc#b"], ["doc#c"]]);
    expect(chunks.every(chunk => chunk.content.startsWith("Policy\n") && chunk.customerId === 7)).toBe(true);
  });

  it("makes overlapping windows that together contain every section", () => {
    const chunks = chunkDocuments([document], "fixed");

    expect(chunks.every(chunk => chunk.content.length <= WINDOW + "Policy\n".length)).toBe(true);
    expect(new Set(chunks.flatMap(chunk => chunk.refs))).toEqual(new Set(["doc#a", "doc#b", "doc#c"]));
    expect(chunks[1]!.content).toContain(chunks[0]!.content.slice(-OVERLAP + 10));
  });
});

describe("retrieval metrics", () => {
  it("measures presence and position, ignoring questions with nothing to find", () => {
    const metrics = measure([
      { expected: ["x"], returned: [["x"], ["y"]] },
      { expected: ["x"], returned: [["y"], ["z", "x"]] },
      { expected: ["x"], returned: [["y"]] },
      { expected: [], returned: [["y"]] },
    ]);

    expect(metrics).toEqual({ questions: 3, hitAt5: 2 / 3, hitAt1: 1 / 3, mrr: 0.5 });
  });

  it("puts first what is well placed in both lists", () => {
    expect(fuse([["a", "b", "c"], ["b", "d"]], item => item, 3)).toEqual(["b", "a", "d"]);
  });
});
