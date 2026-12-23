import { Role } from "./Viewer";

export interface User {
    id: number;
    email: string;
    passwordHash: string;
    role: Role;
    /** The portfolio the user sees; administrators have none. */
    managerId: number | null;
}
