import { BadRequestException, Body, ConflictException, Controller, HttpCode, Inject, Post, UnauthorizedException, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CreateUserInput, CreateUserUseCase } from '../../../core/application/use-cases/CreateUserUseCase';
import { LoginUseCase } from '../../../core/application/use-cases/LoginUseCase';
import { EmailTakenError, InvalidCredentialsError, InvalidInputError } from '../../../core/domain/errors/errors';
import { AdminGuard, AuthGuard, UserThrottlerGuard } from './guards';

@Controller('api/v1')
export class AuthController {
    constructor(
        @Inject(LoginUseCase) private readonly login: LoginUseCase,
        @Inject(CreateUserUseCase) private readonly createUser: CreateUserUseCase
    ) {}

    @Post('auth/login')
    @HttpCode(200)
    @UseGuards(UserThrottlerGuard)
    @Throttle({ default: { limit: 5, ttl: 60_000 } })
    async signIn(@Body() body: { email?: unknown; password?: unknown }) {
        const { email, password } = body ?? {};
        if (typeof email !== 'string' || typeof password !== 'string' || password.length > 128) {
            throw new BadRequestException('Email and password are required');
        }

        try {
            return { accessToken: await this.login.execute(email, password), tokenType: 'Bearer', expiresIn: 900 };
        } catch (error) {
            if (error instanceof InvalidCredentialsError) throw new UnauthorizedException(error.message);
            throw error;
        }
    }

    @Post('users')
    @UseGuards(AuthGuard, AdminGuard)
    async create(@Body() body: CreateUserInput) {
        try {
            return await this.createUser.execute(body ?? {});
        } catch (error) {
            if (error instanceof InvalidInputError) throw new BadRequestException(error.message);
            if (error instanceof EmailTakenError) throw new ConflictException(error.message);
            throw error;
        }
    }
}
