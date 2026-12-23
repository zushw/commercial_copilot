import 'reflect-metadata';
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { FakeLlmAdapter } from "../adapters/out/ai/FakeLlmAdapter";
import { DatabasePort } from "../core/application/ports/out/DatabasePort";
import { CopilotAssistant } from "../core/application/services/CopilotAssistant";
import { AppModule, ASSISTANT, CACHE, DATABASE } from "./app.module";

// The real HTTP application, with the model, the database and the cache replaced.
describe("HTTP API", () => {
  let app: INestApplication;

  const database: DatabasePort = {
    getSchemaDefinition: async () => "schema",
    // The reply takes longer for manager 3, so the requests below finish out of order.
    executeReadQuery: async (_, viewer) => {
      await new Promise(resolve => setTimeout(resolve, viewer.managerId === "3" ? 30 : 1));
      return [{ viewer: viewer.managerId }];
    },
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DATABASE).useValue(database)
      .overrideProvider(ASSISTANT).useValue(new CopilotAssistant(new FakeLlmAdapter()))
      .overrideProvider(CACHE).useValue({ get: async () => null, set: async () => {} })
      .compile();
    app = module.createNestApplication({ logger: false });
    await app.init();
  });

  afterAll(() => app.close());

  const ask = (token: string, body: object = { question: "Who are my best customers?" }) =>
    request(app.getHttpServer()).post("/api/v1/copilot/ask").set("Authorization", `Bearer ${token}`).send(body);

  const events = (text: string) => text.trim().split("\n\n").map(line => JSON.parse(line.replace(/^data: /, "")));

  it("streams progress and then the answer", async () => {
    const response = await ask("token-gerente-silva").expect(200).expect("Content-Type", /text\/event-stream/);

    const received = events(response.text);
    expect(received.slice(0, -1).map(event => event.type)).toEqual(expect.arrayContaining(["progress"]));
    expect(received.at(-1)).toMatchObject({ type: "done", data: { insights: expect.any(Array) } });
  });

  it("gives each of two simultaneous requests its own data", async () => {
    const [manager, admin] = await Promise.all([ask("token-gerente-silva"), ask("token-admin")]);

    expect(events(manager.text).at(-1).data.answer).toContain('"viewer":"3"');
    expect(events(admin.text).at(-1).data.answer).toContain('"viewer":"ADMIN"');
  });

  it("refuses a request without a token or with a wrong one", async () => {
    await request(app.getHttpServer()).post("/api/v1/copilot/ask").send({ question: "x" }).expect(401);
    await ask("wrong").expect(403);
  });

  it.each([{}, { question: "   " }, { question: 42 }])("refuses the body %j", async body => {
    await ask("token-gerente-silva", body).expect(400);
  });

  it("answers the health check", async () => {
    await request(app.getHttpServer()).get("/health").expect(200);
  });
});
