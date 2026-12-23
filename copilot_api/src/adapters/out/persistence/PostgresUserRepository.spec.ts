import { Client } from "pg";
import { EmailTakenError, InvalidInputError } from "../../../core/domain/errors/errors";
import { Argon2PasswordHasher } from "../auth/Argon2PasswordHasher";
import { PostgresUserRepository } from "./PostgresUserRepository";

// Needs a real database with db/init loaded. Skipped when the URLs are not set.
const authUrl = process.env.TEST_AUTH_DATABASE_URL;
const readerUrl = process.env.TEST_DATABASE_URL;
const describeWithDatabase = authUrl && readerUrl ? describe : describe.skip;

describeWithDatabase("PostgresUserRepository", () => {
  let users: PostgresUserRepository;
  const newUser = () => ({
    email: `test-${Date.now()}@example.com`, passwordHash: "hash", role: "PORTFOLIO_MANAGER" as const, managerId: 2,
  });

  beforeAll(() => {
    users = new PostgresUserRepository(authUrl!);
  });

  afterAll(() => users.close());

  it("finds a demo user whose stored hash matches the documented password", async () => {
    const carla = await users.findByEmail("carla@example.com");

    expect(carla).toMatchObject({ role: "PORTFOLIO_MANAGER", managerId: 3 });
    await expect(new Argon2PasswordHasher().verify(carla!.passwordHash, "copilot-demo-2026")).resolves.toBe(true);
  });

  it("creates a user once", async () => {
    const user = newUser();

    await expect(users.create(user)).resolves.toMatchObject({ email: user.email, managerId: 2 });
    await expect(users.create(user)).rejects.toThrow(EmailTakenError);
  });

  it("refuses a manager that does not exist", async () => {
    await expect(users.create({ ...newUser(), email: "other@example.com", managerId: 999 })).rejects.toThrow(InvalidInputError);
  });

  it("keeps the users table out of reach of the role that runs the model's SQL", async () => {
    const reader = new Client({ connectionString: readerUrl });
    await reader.connect();

    await expect(reader.query("SELECT * FROM users")).rejects.toThrow("permission denied");
    await reader.end();
  });
});
