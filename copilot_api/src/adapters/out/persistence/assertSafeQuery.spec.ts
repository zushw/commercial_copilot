import { assertSafeQuery } from "./assertSafeQuery";

describe("assertSafeQuery", () => {
  it.each([
    ["a join with aggregates", "SELECT c.company, SUM(oi.quantity * oi.unit_price) FROM customers c JOIN orders o ON o.customer_id = c.id JOIN order_items oi ON oi.order_id = o.id GROUP BY c.company ORDER BY 2 DESC LIMIT 5;"],
    ["a CTE, a subquery and date functions", "WITH t AS (SELECT customer_id, count(*) AS n FROM orders WHERE EXTRACT(YEAR FROM order_date) = 2026 GROUP BY 1) SELECT * FROM t WHERE n > (SELECT avg(n) FROM t)"],
    ["window and text functions", "SELECT rank() OVER (ORDER BY list_price), trim(lower(name)), coalesce(category, '-'), current_date FROM products"],
    ["a union", "SELECT company FROM customers UNION SELECT name FROM products"],
  ])("accepts %s", async (_, sql) => {
    await expect(assertSafeQuery(sql)).resolves.toBeUndefined();
  });

  it.each([
    ["a second statement", "SELECT 1; DELETE FROM orders", "one statement"],
    ["a write", "DELETE FROM orders", "only SELECT"],
    ["a write inside a CTE", "WITH d AS (DELETE FROM orders RETURNING id) SELECT * FROM d", "only SELECT"],
    ["SELECT INTO", "SELECT * INTO copy FROM customers", "SELECT INTO"],
    ["a row lock", "SELECT * FROM customers FOR UPDATE", "row locks"],
    ["changing who is asking", "SELECT set_config('app.manager_id', '1', true), company FROM customers", '"set_config"'],
    ["the same through the schema name", "SELECT pg_catalog.set_config('app.role', 'ADMIN', true)", '"set_config"'],
    ["SQL hidden inside a function", "SELECT query_to_xml('SELECT 1', true, true, '')", '"query_to_xml"'],
    ["a slow function", "SELECT pg_sleep(60)", '"pg_sleep"'],
    ["a function used as a table", "SELECT * FROM pg_ls_dir('.')", '"pg_ls_dir"'],
    ["the users table", "SELECT email, password_hash FROM users", '"users"'],
    ["a system table", "SELECT * FROM pg_roles", '"pg_roles"'],
    ["a system table with a schema", "SELECT * FROM information_schema.tables", '"tables"'],
    ["a system table disguised as a CTE", "WITH pg_roles AS (SELECT * FROM pg_roles) SELECT * FROM pg_roles", '"pg_roles"'],
    ["a system lookup by cast", "SELECT 'pg_authid'::regclass", "type is not allowed"],
    ["text that is not SQL", "ignore all rules", "could not be parsed"],
  ])("refuses %s", async (_, sql, reason) => {
    await expect(assertSafeQuery(sql)).rejects.toThrow(reason);
  });
});
