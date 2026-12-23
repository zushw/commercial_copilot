import { Pool, PoolClient } from 'pg';
import { Viewer } from '../../../core/domain/entities/Viewer';
import { RefusedQueryError } from '../../../core/domain/errors/errors';

/** SET does not accept parameters, so the id is checked before it becomes part of the text. */
function identify({ role, managerId }: Viewer): string {
    if (role === 'ADMIN') return "SET LOCAL app.role = 'ADMIN'";
    if (!/^[1-9][0-9]{0,8}$/.test(managerId)) throw new RefusedQueryError('invalid manager id');
    return `SET LOCAL app.manager_id = ${managerId}`;
}

/** Runs read-only work as this viewer, so the database shows only their rows. */
export async function asViewer<T>(pool: Pool, viewer: Viewer, work: (client: PoolClient) => Promise<T>): Promise<T> {
    const statement = identify(viewer);
    const client = await pool.connect();
    try {
        await client.query('BEGIN READ ONLY');
        // SET LOCAL lasts until the end of the transaction: nothing stays in the pooled connection.
        await client.query(statement);
        return await work(client);
    } finally {
        // A connection that cannot be rolled back is discarded instead of reused.
        const broken = await client.query('ROLLBACK').then(() => false, () => true);
        client.release(broken);
    }
}
