import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthController } from '../adapters/in/http/AuthController';
import { TOKENS } from '../adapters/in/http/guards';
import { Argon2PasswordHasher } from '../adapters/out/auth/Argon2PasswordHasher';
import { JwtTokenService } from '../adapters/out/auth/JwtTokenService';
import { PostgresUserRepository } from '../adapters/out/persistence/PostgresUserRepository';
import { PasswordHasher, TokenService, UserRepository } from '../core/application/ports/out/AuthPorts';
import { CreateUserUseCase } from '../core/application/use-cases/CreateUserUseCase';
import { LoginUseCase } from '../core/application/use-cases/LoginUseCase';
import { CopilotController } from '../adapters/in/http/CopilotController';
import { HealthController } from '../adapters/in/http/HealthController';
import { createLlm } from '../adapters/out/ai/createLlm';
import { E5Embedder } from '../adapters/out/ai/E5Embedder';
import { PostgresKnowledgeRepository } from '../adapters/out/persistence/PostgresKnowledgeRepository';
import { DocumentSearch } from '../core/application/services/DocumentSearch';
import { RedisAdapter } from '../adapters/out/cache/RedisAdapter';
import { PostgresDatabaseAdapter } from '../adapters/out/persistence/PostgresDatabaseAdapter';
import { AssistantPort } from '../core/application/ports/out/AssistantPort';
import { CachePort } from '../core/application/ports/out/CachePort';
import { DatabasePort } from '../core/application/ports/out/DatabasePort';
import { CopilotAssistant } from '../core/application/services/CopilotAssistant';
import { ProcessCopilotQueryUseCase } from '../core/application/use-cases/ProcessCopilotQueryUseCase';

// Interfaces do not exist at runtime, so each port is identified by a token.
export const DATABASE = Symbol('DatabasePort');
export const ASSISTANT = Symbol('AssistantPort');
export const CACHE = Symbol('CachePort');
export const USERS = Symbol('UserRepository');
export const HASHER = Symbol('PasswordHasher');
export const DOCUMENTS = Symbol('DocumentSearch');

const required = (name: string) => {
    const value = process.env[name];
    if (!value) throw new Error(`${name} is required.`);
    return value;
};

/** The only place where NestJS meets the core: its classes carry no framework decorators. */
@Module({
    // Default limit per user and route. Counted in memory, so it is per instance.
    imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 10 }])],
    controllers: [AuthController, CopilotController, HealthController],
    providers: [
        { provide: DATABASE, useFactory: () => new PostgresDatabaseAdapter(required('DATABASE_URL')) },
        { provide: ASSISTANT, useFactory: () => new CopilotAssistant(createLlm(process.env)) },
        {
            provide: DOCUMENTS,
            useFactory: () => new DocumentSearch(new E5Embedder(), new PostgresKnowledgeRepository(required('DATABASE_URL'))),
        },
        {
            provide: CACHE,
            useFactory: async () => {
                const redis = new RedisAdapter();
                await redis.connect();
                return redis;
            },
        },
        { provide: USERS, useFactory: () => new PostgresUserRepository(required('AUTH_DATABASE_URL')) },
        { provide: HASHER, useFactory: () => new Argon2PasswordHasher() },
        { provide: TOKENS, useFactory: () => new JwtTokenService(required('JWT_SECRET')) },
        {
            provide: LoginUseCase,
            useFactory: (users: UserRepository, hasher: PasswordHasher, tokens: TokenService) =>
                new LoginUseCase(users, hasher, tokens),
            inject: [USERS, HASHER, TOKENS],
        },
        {
            provide: CreateUserUseCase,
            useFactory: (users: UserRepository, hasher: PasswordHasher) => new CreateUserUseCase(users, hasher),
            inject: [USERS, HASHER],
        },
        {
            provide: ProcessCopilotQueryUseCase,
            useFactory: (assistant: AssistantPort, database: DatabasePort, documents: DocumentSearch, cache: CachePort) =>
                new ProcessCopilotQueryUseCase(assistant, database, documents, cache),
            inject: [ASSISTANT, DATABASE, DOCUMENTS, CACHE],
        },
    ],
})
export class AppModule {}
