-- Permission enforced by the database: the API states who is asking in each transaction
-- (app.manager_id, or app.role = 'ADMIN') and copilot_reader only sees the matching rows.
-- With nothing stated, it sees no rows.

ALTER TABLE managers ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY own_row ON managers FOR SELECT TO copilot_reader USING (
    current_setting('app.role', true) = 'ADMIN'
    OR id = nullif(current_setting('app.manager_id', true), '')::integer
);

CREATE POLICY own_customers ON customers FOR SELECT TO copilot_reader USING (
    current_setting('app.role', true) = 'ADMIN'
    OR manager_id = nullif(current_setting('app.manager_id', true), '')::integer
);

-- The subqueries are filtered by the policies above, so each table follows its parent.
CREATE POLICY own_orders ON orders FOR SELECT TO copilot_reader USING (
    EXISTS (SELECT 1 FROM customers c WHERE c.id = orders.customer_id)
);

CREATE POLICY own_order_items ON order_items FOR SELECT TO copilot_reader USING (
    EXISTS (SELECT 1 FROM orders o WHERE o.id = order_items.order_id)
);

-- A SELECT could otherwise call set_config() and pretend to be someone else.
REVOKE EXECUTE ON FUNCTION pg_catalog.set_config(text, text, boolean) FROM PUBLIC;
