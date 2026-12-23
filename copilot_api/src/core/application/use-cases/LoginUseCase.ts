import { InvalidCredentialsError } from "../../domain/errors/errors";
import { PasswordHasher, TokenService, UserRepository } from "../ports/out/AuthPorts";

export class LoginUseCase {
    private dummyHash: Promise<string> | undefined;

    constructor(
        private readonly users: UserRepository,
        private readonly hasher: PasswordHasher,
        private readonly tokens: TokenService
    ) {}

    async execute(email: string, password: string): Promise<string> {
        const user = await this.users.findByEmail(email.trim().toLowerCase());

        // An unknown email costs the same time as a wrong password, so neither reveals which accounts exist.
        this.dummyHash ??= this.hasher.hash('no such user');
        const matches = await this.hasher.verify(user?.passwordHash ?? await this.dummyHash, password);

        if (!user || !matches) throw new InvalidCredentialsError();

        return this.tokens.issue({
            userId: user.id,
            role: user.role,
            managerId: user.role === 'ADMIN' ? 'ADMIN' : String(user.managerId)
        });
    }
}
