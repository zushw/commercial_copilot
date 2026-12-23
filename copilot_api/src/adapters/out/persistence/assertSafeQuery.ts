import { parse } from 'libpg-query';

const TABLES = new Set(['managers', 'customers', 'products', 'orders', 'order_items']);

// Extend this list when a legitimate question is refused.
const FUNCTIONS = new Set([
    'abs', 'age', 'array_agg', 'avg', 'bool_and', 'bool_or', 'btrim', 'ceil', 'concat', 'concat_ws', 'count',
    'date_part', 'date_trunc', 'dense_rank', 'extract', 'first_value', 'floor', 'lag', 'last_value', 'lead',
    'left', 'length', 'lower', 'ltrim', 'make_date', 'max', 'min', 'mode', 'now', 'ntile', 'percentile_cont',
    'percentile_disc', 'position', 'rank', 'replace', 'right', 'round', 'row_number', 'rtrim', 'stddev',
    'string_agg', 'substring', 'sum', 'to_char', 'to_date', 'upper',
]);

export class UnsafeQueryError extends Error {
    constructor(reason: string) {
        super(`Security Violation: ${reason}.`);
    }
}

type Node = Record<string, any>;

/** Visits every node of the syntax tree, whatever its depth. */
function walk(value: unknown, visit: (key: string, node: any) => void): void {
    if (Array.isArray(value)) {
        value.forEach(item => walk(item, visit));
    } else if (value !== null && typeof value === 'object') {
        for (const [key, child] of Object.entries(value)) {
            visit(key, child);
            walk(child, visit);
        }
    }
}

const names = (list: Node[] = []): string[] => list.map(item => item.String?.sval ?? '');

/**
 * Accepts a single read-only SELECT over the application tables, using only known functions.
 * The query is read with PostgreSQL's own parser, so it is understood as the database would.
 */
export async function assertSafeQuery(sql: string): Promise<void> {
    let statements: Node[];
    try {
        statements = (await parse(sql)).stmts ?? [];
    } catch {
        throw new UnsafeQueryError('the query could not be parsed');
    }

    if (statements.length !== 1) throw new UnsafeQueryError('only one statement is allowed');
    if (!statements[0]!.stmt?.SelectStmt) throw new UnsafeQueryError('only SELECT queries are allowed');

    const ctes = new Set<string>();
    walk(statements, (key, node) => {
        if (key === 'CommonTableExpr') ctes.add(node.ctename);
    });

    walk(statements, (key, node) => {
        if (key.endsWith('Stmt') && key !== 'SelectStmt') throw new UnsafeQueryError('only SELECT queries are allowed');
        if (key === 'intoClause') throw new UnsafeQueryError('SELECT INTO is not allowed');
        if (key === 'lockingClause') throw new UnsafeQueryError('row locks are not allowed');

        if (key === 'RangeVar') {
            // System tables start with "pg_", so a CTE cannot be used to disguise one.
            const known = TABLES.has(node.relname) || (ctes.has(node.relname) && !node.relname.startsWith('pg_'));
            if (node.schemaname || !known) throw new UnsafeQueryError(`table "${node.relname}" is not allowed`);
        }

        if (key === 'FuncCall') {
            const parts = names(node.funcname);
            const name = parts[parts.length - 1]!;
            const schemaAllowed = parts.length === 1 || (parts.length === 2 && parts[0] === 'pg_catalog');
            if (!schemaAllowed || !FUNCTIONS.has(name)) throw new UnsafeQueryError(`function "${name}" is not allowed`);
        }

        // Casts such as 'x'::regclass look up the system catalog.
        if (key === 'typeName' && names(node.names).some(name => name.startsWith('reg'))) {
            throw new UnsafeQueryError('this type is not allowed');
        }
    });
}
