-- Fictional food wholesaler. Each customer belongs to one portfolio manager.

CREATE TABLE managers (
    id      integer PRIMARY KEY,
    name    text NOT NULL,
    region  text NOT NULL
);

CREATE TABLE customers (
    id          integer PRIMARY KEY,
    manager_id  integer NOT NULL REFERENCES managers (id),
    company     text NOT NULL UNIQUE,
    segment     text NOT NULL,
    city        text NOT NULL,
    state       char(2) NOT NULL,
    since       date NOT NULL
);

CREATE TABLE products (
    id          integer PRIMARY KEY,
    name        text NOT NULL UNIQUE,
    category    text NOT NULL,
    unit        text NOT NULL,
    list_price  numeric(10, 2) NOT NULL CHECK (list_price > 0)
);

CREATE TABLE orders (
    id            integer PRIMARY KEY,
    customer_id   integer NOT NULL REFERENCES customers (id),
    order_date    date NOT NULL,
    shipped_date  date,
    status        text NOT NULL CHECK (status IN ('open', 'shipped', 'cancelled'))
);

CREATE TABLE order_items (
    order_id    integer NOT NULL REFERENCES orders (id),
    product_id  integer NOT NULL REFERENCES products (id),
    quantity    integer NOT NULL CHECK (quantity > 0),
    unit_price  numeric(10, 2) NOT NULL CHECK (unit_price > 0),
    discount    numeric(4, 2) NOT NULL CHECK (discount >= 0 AND discount < 1),
    PRIMARY KEY (order_id, product_id)
);

CREATE INDEX ON customers (manager_id);
CREATE INDEX ON orders (customer_id);

-- The API runs the model's SQL with this role, which can only read.
-- The password is for the local container only.
CREATE ROLE copilot_reader LOGIN PASSWORD 'copilot_reader';
GRANT SELECT ON managers, customers, products, orders, order_items TO copilot_reader;
ALTER ROLE copilot_reader SET default_transaction_read_only = on;
ALTER ROLE copilot_reader SET statement_timeout = '5s';
