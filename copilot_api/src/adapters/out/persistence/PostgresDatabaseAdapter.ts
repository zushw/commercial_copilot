import { Pool } from 'pg';
import { DatabasePort } from '../../../core/application/ports/out/DatabasePort';
import { Viewer } from '../../../core/domain/entities/Viewer';
import { assertSafeQuery } from './assertSafeQuery';
import { RefusedQueryError } from '../../../core/domain/errors/errors';

export class PostgresDatabaseAdapter implements DatabasePort {
    private pool: Pool;

    constructor(connectionString: string) {
        this.pool = new Pool({ connectionString, max: 10 });
    }

    async executeReadQuery(sqlQuery: string, viewer: Viewer): Promise<any[]> {
        const identify = this.identify(viewer);
        await assertSafeQuery(sqlQuery);

        const client = await this.pool.connect();
        try {
            await client.query('BEGIN READ ONLY');
            // SET LOCAL lasts until the end of the transaction: nothing stays in the pooled connection.
            await client.query(identify);
            // The extended protocol makes PostgreSQL refuse more than one statement per query.
            const query = { text: sqlQuery, queryMode: 'extended' };
            const result = await client.query(query);
            return result.rows;
        } catch (error) {
            console.log('[PostgresAdapter] Query execution failed:', error);
            throw new Error('Failed to execute database query.');
        } finally {
            // A connection that cannot be rolled back is discarded instead of reused.
            const broken = await client.query('ROLLBACK').then(() => false, () => true);
            client.release(broken);
        }
    }

    /** SET does not accept parameters, so the id is checked before it becomes part of the text. */
    private identify({ role, managerId }: Viewer): string {
        if (role === 'ADMIN') return "SET LOCAL app.role = 'ADMIN'";
        if (!/^[1-9][0-9]{0,8}$/.test(managerId)) {
            throw new RefusedQueryError('invalid manager id');
        }
        return `SET LOCAL app.manager_id = ${managerId}`;
    }

    async getSchemaDefinition(): Promise<string> {
        return `
            PostgreSQL schema of a food wholesaler:

            - managers (id, name, region)
            - customers (id, manager_id, company, segment, city, state, since)
            - products (id, name, category, unit, list_price)
            - orders (id, customer_id, order_date, shipped_date, status)  -- status: 'open', 'shipped', 'cancelled'
            - order_items (order_id, product_id, quantity, unit_price, discount)  -- discount is a fraction, 0.05 = 5%

            Relationships:
            - customers.manager_id references managers.id
            - orders.customer_id references customers.id
            - order_items.order_id references orders.id
            - order_items.product_id references products.id

            The value of an order item is quantity * unit_price * (1 - discount).
            Cancelled orders do not count as sales.
        `;
    }

    async close(): Promise<void> {
        await this.pool.end();
    }
}
