import { User } from "../../domain/entities/User";
import { Role } from "../../domain/entities/Viewer";
import { InvalidInputError } from "../../domain/errors/errors";
import { PasswordHasher, UserRepository } from "../ports/out/AuthPorts";

export interface CreateUserInput {
    email?: unknown;
    password?: unknown;
    role?: unknown;
    managerId?: unknown;
}

export class CreateUserUseCase {
    constructor(private readonly users: UserRepository, private readonly hasher: PasswordHasher) {}

    async execute({ email, password, role, managerId }: CreateUserInput): Promise<Omit<User, 'passwordHash'>> {
        if (typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+$/.test(email.trim())) {
            throw new InvalidInputError('A valid email is required');
        }
        if (typeof password !== 'string' || password.length < 12 || password.length > 128) {
            throw new InvalidInputError('The password must have from 12 to 128 characters');
        }
        if (role !== 'ADMIN' && role !== 'PORTFOLIO_MANAGER') {
            throw new InvalidInputError('The role must be ADMIN or PORTFOLIO_MANAGER');
        }
        const isManager = role === 'PORTFOLIO_MANAGER';
        if (isManager ? !Number.isInteger(managerId) : managerId != null) {
            throw new InvalidInputError('managerId is required for a manager and not allowed for an administrator');
        }

        const user = await this.users.create({
            email: email.trim().toLowerCase(),
            passwordHash: await this.hasher.hash(password),
            role: role as Role,
            managerId: isManager ? (managerId as number) : null
        });

        return { id: user.id, email: user.email, role: user.role, managerId: user.managerId };
    }
}
