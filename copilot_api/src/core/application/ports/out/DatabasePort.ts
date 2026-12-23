import { Viewer } from "../../../domain/entities/Viewer";

export interface DatabasePort {
    /** Runs a query returning only what this viewer is allowed to see. */
    executeReadQuery(sqlQuery: string, viewer: Viewer): Promise<any[]>;
    getSchemaDefinition(): Promise<string>;
}