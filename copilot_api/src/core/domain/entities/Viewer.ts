export type Role = 'PORTFOLIO_MANAGER' | 'ADMIN';

/** Who is asking: decides which rows can be seen. */
export interface Viewer {
    managerId: string;
    role: Role;
}
