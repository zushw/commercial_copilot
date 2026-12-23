import { Client } from "pg";
import { Viewer } from "../../../core/domain/entities/Viewer";
import { PostgresDatabaseAdapter } from "./PostgresDatabaseAdapter";

// Needs a real database with db/init loaded. Skipped when TEST_DATABASE_URL is not set.
const url = process.env.TEST_DATABASE_URL;
const describeWithDatabase = url ? describe : describe.skip;

const manager = (managerId: string): Viewer => ({ managerId, role: "PORTFOLIO_MANAGER" });
const admin: Viewer = { managerId: "ADMIN", role: "ADMIN" };

const COUNTS = `SELECT (SELECT count(*) FROM customers)::int AS customers,
  (SELECT count(*) FROM orders)::int AS orders, (SELECT count(*) FROM managers)::int AS managers`;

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

  describe("row level security", () => {
    it("shows a manager only their own rows, even with no filter in the query", async () => {
      const [row] = await database.executeReadQuery(COUNTS, manager("3"));

      expect(row).toMatchObject({ customers: 12, managers: 1 });
      expect(row.orders).toBeLessThan(1000);
    });

    it("returns nothing when the query asks for another manager", async () => {
      await expect(database.executeReadQuery("SELECT * FROM customers WHERE manager_id = 1", manager("3"))).resolves.toEqual([]);
    });

    it("hides the order items of other managers", async () => {
      const rows = await database.executeReadQuery(
        "SELECT DISTINCT c.manager_id FROM order_items oi JOIN orders o ON o.id = oi.order_id JOIN customers c ON c.id = o.customer_id",
        manager("3")
      );
      const [items] = await database.executeReadQuery("SELECT count(*)::int AS n FROM order_items", manager("3"));
      const [all] = await database.executeReadQuery("SELECT count(*)::int AS n FROM order_items", admin);

      expect(rows).toEqual([{ manager_id: 3 }]);
      expect(items.n).toBeLessThan(all.n);
    });

    it("shows everything to an administrator", async () => {
      const [row] = await database.executeReadQuery(COUNTS, admin);

      expect(row).toEqual({ customers: 60, orders: 1000, managers: 5 });
    });

    it("does not leak one viewer into the next on reused connections", async () => {
      const viewers = [admin, manager("1"), manager("3"), admin, manager("2")];
      const results = await Promise.all(
        Array.from({ length: 30 }, (_, i) => database.executeReadQuery(COUNTS, viewers[i % viewers.length]!))
      );

      results.forEach((rows, i) => expect(rows[0].customers).toBe(viewers[i % viewers.length] === admin ? 60 : 12));
    });

    it.each(["3; SET app.role = 'ADMIN'", "ADMIN", "", "-1"])("refuses the manager id %j", async id => {
      await expect(database.executeReadQuery(COUNTS, manager(id))).rejects.toThrow("Security Violation");
    });
  });

  it("refuses a dangerous query before it reaches the database", async () => {
    await expect(database.executeReadQuery("SELECT set_config('app.role', 'ADMIN', true)", manager("3")))
      .rejects.toThrow("Security Violation");
  });

  // Second barrier: what the database itself refuses if the check above had a flaw.
  describe("with the query check out of the way", () => {
    let client: Client;

    beforeAll(async () => {
      client = new Client({ connectionString: url });
      await client.connect();
    });

    afterAll(() => client.end());

    it("shows no rows when nobody is identified", async () => {
      const { rows } = await client.query(COUNTS);

      expect(rows[0]).toEqual({ customers: 0, orders: 0, managers: 0 });
    });

    it("does not let a query change who is asking", async () => {
      await expect(client.query("SELECT set_config('app.role', 'ADMIN', false)")).rejects.toThrow("permission denied");
    });

    it("does not let the role write", async () => {
      await expect(client.query("DELETE FROM order_items")).rejects.toThrow(/read-only|permission denied/);
    });

    it("has a time limit for queries", async () => {
      const { rows } = await client.query("SHOW statement_timeout");

      expect(rows[0]).toEqual({ statement_timeout: "5s" });
    });
  });
});
