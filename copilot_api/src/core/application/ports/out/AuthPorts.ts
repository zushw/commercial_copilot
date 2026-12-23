import { User } from "../../../domain/entities/User";
import { Viewer } from "../../../domain/entities/Viewer";

export type NewUser = Omit<User, 'id'>;

export interface UserRepository {
    findByEmail(email: string): Promise<User | null>;
    /** Throws EmailTakenError or InvalidInputError (unknown manager). */
    create(user: NewUser): Promise<User>;
}

export interface PasswordHasher {
    hash(password: string): Promise<string>;
    verify(hash: string, password: string): Promise<boolean>;
}

/** A signed-in user. */
export interface Session extends Viewer {
    userId: number;
}

export interface TokenService {
    issue(session: Session): Promise<string>;
    /** Returns null for a token that is invalid, altered or expired. */
    read(token: string): Promise<Session | null>;
}
