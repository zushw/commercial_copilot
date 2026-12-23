import { Module } from '@nestjs/common';
import { CopilotController } from '../adapters/in/http/CopilotController';
import { HealthController } from '../adapters/in/http/HealthController';
import { createLlm } from '../adapters/out/ai/createLlm';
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

const required = (name: string) => {
    const value = process.env[name];
    if (!value) throw new Error(`${name} is required.`);
    return value;
};

/** The only place where NestJS meets the core: its classes carry no framework decorators. */
@Module({
    controllers: [CopilotController, HealthController],
    providers: [
        { provide: DATABASE, useFactory: () => new PostgresDatabaseAdapter(required('DATABASE_URL')) },
        { provide: ASSISTANT, useFactory: () => new CopilotAssistant(createLlm(process.env)) },
        {
            provide: CACHE,
            useFactory: async () => {
                const redis = new RedisAdapter();
                await redis.connect();
                return redis;
            },
        },
        {
            provide: ProcessCopilotQueryUseCase,
            useFactory: (assistant: AssistantPort, database: DatabasePort, cache: CachePort) =>
                new ProcessCopilotQueryUseCase(assistant, database, cache),
            inject: [ASSISTANT, DATABASE, CACHE],
        },
    ],
})
export class AppModule {}
