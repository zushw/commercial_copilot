import 'reflect-metadata';
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { FakeLlmAdapter } from "../adapters/out/ai/FakeLlmAdapter";
import { DatabasePort } from "../core/application/ports/out/DatabasePort";
import { CopilotAssistant } from "../core/application/services/CopilotAssistant";
import { Argon2PasswordHasher } from "../adapters/out/auth/Argon2PasswordHasher";
import { JwtTokenService } from "../adapters/out/auth/JwtTokenService";
import { UserRepository } from "../core/application/ports/out/AuthPorts";
import { User } from "../core/domain/entities/User";
import { EmailTakenError, RefusedQueryError } from "../core/domain/errors/errors";
import { AppModule, ASSISTANT, CACHE, DATABASE, DOCUMENTS, USERS } from "./app.module";

// The real HTTP application, with the model, the database and the cache replaced.
describe("HTTP API", () => {
  let app: INestApplication;

  const SECRET = "test-secret-with-at-least-32-characters";
  const PASSWORD = "test-password-123";
  let users: User[];
  let failure: Error | undefined;

  const database: DatabasePort = {
    getSchemaDefinition: async () => "schema",
    // The reply takes longer for manager 3, so the requests below finish out of order.
    executeReadQuery: async (_, viewer) => {
      if (failure) throw failure;
      await new Promise(resolve => setTimeout(resolve, viewer.managerId === "3" ? 30 : 1));
      return [{ viewer: viewer.managerId }];
    },
  };

  const repository: UserRepository = {
    findByEmail: async email => users.find(user => user.email === email) ?? null,
    create: async user => {
      if (users.some(existing => existing.email === user.email)) throw new EmailTakenError();
      const created = { ...user, id: users.length + 1 };
      users.push(created);
      return created;
    },
  };

  let passwordHash: string;
  beforeAll(async () => {
    process.env.JWT_SECRET = SECRET;
    passwordHash = await new Argon2PasswordHasher().hash(PASSWORD);
  });

  // A new application for each test, so the request limits start from zero.
  beforeEach(async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    failure = undefined;
    users = [
      { id: 1, email: "carla@example.com", passwordHash, role: "PORTFOLIO_MANAGER", managerId: 3 },
      { id: 2, email: "admin@example.com", passwordHash, role: "ADMIN", managerId: null },
    ];
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DATABASE).useValue(database)
      .overrideProvider(DOCUMENTS).useValue({
        search: async () => [{ title: "Doc", customerId: null, refs: ["doc#section"], content: "text", similarity: 0.9 }],
      })
      .overrideProvider(ASSISTANT).useValue(new CopilotAssistant(new FakeLlmAdapter()))
      .overrideProvider(CACHE).useValue({ get: async () => null, set: async () => {} })
      .overrideProvider(USERS).useValue(repository)
      .compile();
    app = module.createNestApplication({ logger: false });
    await app.init();
  });

  afterEach(async () => {
    await app.close();
    jest.restoreAllMocks();
  });

  const post = (path: string, body: object, token?: string) => {
    const call = request(app.getHttpServer()).post(path);
    if (token) call.set("Authorization", `Bearer ${token}`);
    return call.send(body);
  };

  const login = (email: string, password = PASSWORD) => post("/api/v1/auth/login", { email, password });
  const tokenFor = async (email: string) => (await login(email).expect(200)).body.accessToken as string;
  const ask = (token?: string, body: object = { question: "Who are my best customers?" }) =>
    post("/api/v1/copilot/ask", body, token);

  const events = (text: string) => text.trim().split("\n\n").map(line => JSON.parse(line.replace(/^data: /, "")));
  const lastEvent = (text: string) => events(text).at(-1);

  describe("signing in", () => {
    it("accepts the email in any letter case", async () => {
      await expect(tokenFor(" Carla@Example.com ")).resolves.toEqual(expect.any(String));
    });

    it("answers the same to a wrong password and to an unknown email", async () => {
      const wrong = await login("carla@example.com", "wrong-password").expect(401);
      const unknown = await login("nobody@example.com").expect(401);

      expect(wrong.body).toEqual(unknown.body);
    });

    it("blocks after 5 attempts in a minute", async () => {
      for (let i = 0; i < 5; i++) await login("carla@example.com", "wrong-password").expect(401);

      await login("carla@example.com").expect(429);
    });
  });

  describe("tokens", () => {
    const session = { userId: 1, role: "PORTFOLIO_MANAGER" as const, managerId: "3" };
    const unsigned = () => {
      const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
      return `${part({ alg: "none", typ: "JWT" })}.${part({ sub: "1", role: "ADMIN", managerId: "ADMIN" })}.`;
    };

    it.each([
      ["no token", async () => undefined],
      ["text that is not a token", async () => "token-admin"],
      ["a token signed with another secret", () => new JwtTokenService("another-secret-with-32-characters!!").issue(session)],
      ["an expired token", () => new JwtTokenService(SECRET, -1).issue(session)],
      ["an unsigned token", async () => unsigned()],
    ])("refuses %s", async (_, token) => {
      await ask(await token()).expect(401);
    });

    it("refuses a token whose content was changed", async () => {
      const [header, , signature] = (await tokenFor("carla@example.com")).split(".");
      const forged = Buffer.from(JSON.stringify({ sub: "1", role: "ADMIN", managerId: "ADMIN" })).toString("base64url");

      await ask(`${header}.${forged}.${signature}`).expect(401);
    });
  });

  describe("asking", () => {
    it("streams progress and then the answer", async () => {
      const response = await ask(await tokenFor("carla@example.com")).expect(200).expect("Content-Type", /text\/event-stream/);

      expect(events(response.text)[0]).toMatchObject({ type: "progress" });
      expect(lastEvent(response.text)).toMatchObject({
        type: "done", data: { insights: expect.any(Array), sources: [{ number: 1, ref: "doc#section" }] },
      });
    });

    it("gives each of two simultaneous requests its own data", async () => {
      const [manager, admin] = await Promise.all([
        ask(await tokenFor("carla@example.com")),
        ask(await tokenFor("admin@example.com")),
      ]);

      expect(lastEvent(manager.text).data.answer).toContain('"viewer":"3"');
      expect(lastEvent(admin.text).data.answer).toContain('"viewer":"ADMIN"');
    });

    it.each([{}, { question: "   " }, { question: 42 }, { question: "x".repeat(501) }])("refuses the body %j", async body => {
      await ask(await tokenFor("carla@example.com"), body).expect(400);
    });

    it.each([
      [new Error('relation "secret_table" does not exist'), "Something went wrong"],
      [new RefusedQueryError('table "users" is not allowed'), "cannot be answered"],
    ])("does not show the details of an error", async (error, expected) => {
      failure = error;

      const response = await ask(await tokenFor("carla@example.com"));

      expect(lastEvent(response.text)).toMatchObject({ type: "error", message: expect.stringContaining(expected) });
      expect(response.text).not.toMatch(/secret_table|users/);
    });

    it("limits each user to 10 questions a minute, without affecting others", async () => {
      const carla = await tokenFor("carla@example.com");
      for (let i = 0; i < 10; i++) await ask(carla).expect(200);

      await ask(carla).expect(429);
      await ask(await tokenFor("admin@example.com")).expect(200);
    });
  });

  describe("creating users", () => {
    const newUser = { email: "diego@example.com", password: "a-long-password", role: "PORTFOLIO_MANAGER", managerId: 4 };

    it("lets an administrator create a user who can then sign in", async () => {
      const response = await post("/api/v1/users", newUser, await tokenFor("admin@example.com")).expect(201);

      expect(response.body).toEqual({ id: 3, email: newUser.email, role: newUser.role, managerId: 4 });
      expect(users[2]!.passwordHash).toContain("$argon2id$");
      await login(newUser.email, newUser.password).expect(200);
    });

    it("refuses a manager and someone who is not signed in", async () => {
      await post("/api/v1/users", newUser, await tokenFor("carla@example.com")).expect(403);
      await post("/api/v1/users", newUser).expect(401);
      expect(users).toHaveLength(2);
    });

    it.each([
      [{ password: "short" }, 400],
      [{ role: "ROOT" }, 400],
      [{ role: "ADMIN" }, 400],
      [{ managerId: "4" }, 400],
      [{ email: "carla@example.com" }, 409],
    ])("refuses %j", async (change, status) => {
      await post("/api/v1/users", { ...newUser, ...change }, await tokenFor("admin@example.com")).expect(status);
    });
  });

  it("answers the health check", async () => {
    await request(app.getHttpServer()).get("/health").expect(200);
  });
});
