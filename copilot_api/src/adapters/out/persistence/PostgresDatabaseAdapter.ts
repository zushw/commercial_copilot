import { Pool } from 'pg';
import { DatabasePort } from '../../../core/application/ports/out/DatabasePort';
import { Viewer } from '../../../core/domain/entities/Viewer';
import { assertSafeQuery } from './assertSafeQuery';
import { asViewer } from './viewerTransaction';
import { RefusedQueryError } from '../../../core/domain/errors/errors';

export class PostgresDatabaseAdapter implements DatabasePort {
    private pool: Pool;

    constructor(connectionString: string) {
        this.pool = new Pool({ connectionString, max: 10 });
    }

    async executeReadQuery(sqlQuery: string, viewer: Viewer): Promise<any[]> {
        await assertSafeQuery(sqlQuery);

        try {
            return await asViewer(this.pool, viewer, async client => {
                // The extended protocol makes PostgreSQL refuse more than one statement per query.
                const query = { text: sqlQuery, queryMode: 'extended' };
                return (await client.query(query)).rows;
            });
        } catch (error) {
            if (error instanceof RefusedQueryError) throw error;
            console.log('[PostgresAdapter] Query execution failed:', error);
            throw new Error('Failed to execute database query.');
        }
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
