import { InMemoryMessageBroker } from "./InMemoryMessageBroker";

const after = <T>(ms: number, value: T) => new Promise<T>(resolve => setTimeout(() => resolve(value), ms));

describe("InMemoryMessageBroker", () => {
  it("delivers each reply only to the request that asked for it", async () => {
    const broker = new InMemoryMessageBroker();
    broker.subscribe("WORKER", ({ manager, delay }) => after(delay, `data of ${manager}`));

    // The second request answers first: with a shared reply channel, both callers received it.
    const replies = await Promise.all([
      broker.request("WORKER", { manager: "A", delay: 30 }),
      broker.request("WORKER", { manager: "B", delay: 1 }),
    ]);

    expect(replies).toEqual(["data of A", "data of B"]);
  });

  it("rejects with the error message of the worker", async () => {
    const broker = new InMemoryMessageBroker();
    broker.subscribe("WORKER", async () => {
      throw new Error("database is down");
    });
    jest.spyOn(console, "error").mockImplementation(() => {});

    await expect(broker.request("WORKER", {})).rejects.toThrow("database is down");
  });
});
