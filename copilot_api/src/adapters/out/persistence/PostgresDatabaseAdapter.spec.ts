import { PostgresDatabaseAdapter } from "./PostgresDatabaseAdapter";

// Needs a real database with db/init loaded. Skipped when TEST_DATABASE_URL is not set.
const url = process.env.TEST_DATABASE_URL;
const describeWithDatabase = url ? describe : describe.skip;

describeWithDatabase("PostgresDatabaseAdapter", () => {
  let database: PostgresDatabaseAdapter;

  beforeAll(() => {
    jest.spyOn(console, "log").mockImplementation(() => {});
    database = new PostgresDatabaseAdapter(url!);
  });

  afterAll(async () => {
    await database.close();
    jest.restoreAllMocks();
  });

  it("finds the sample data", async () => {
    const [row] = await database.executeReadQuery(
      "SELECT (SELECT count(*) FROM customers)::int AS customers, (SELECT count(*) FROM orders)::int AS orders"
    );

    expect(row).toEqual({ customers: 60, orders: 1000 });
  });

  it.each([
    ["a second statement", "SELECT 1; DELETE FROM order_items"],
    ["a write inside a query", "SELECT nextval('x') FROM (DELETE FROM order_items RETURNING 1) d"],
  ])("refuses %s", async (_, sql) => {
    await expect(database.executeReadQuery(sql)).rejects.toThrow("Failed to execute");
  });

  it("connects with a role that cannot write", async () => {
    const [row] = await database.executeReadQuery(
      "SELECT has_table_privilege(current_user, 'order_items', 'DELETE') AS can_delete, has_table_privilege(current_user, 'customers', 'UPDATE') AS can_update"
    );

    expect(row).toEqual({ can_delete: false, can_update: false });
  });
});
