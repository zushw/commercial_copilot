import { CanActivate, ExecutionContext, ForbiddenException, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { Request } from 'express';
import { Session, TokenService } from '../../../core/application/ports/out/AuthPorts';

export const TOKENS = Symbol('TokenService');

export type AuthenticatedRequest = Request & { session?: Session };

/** Who is asking: requires a valid token. */
@Injectable()
export class AuthGuard implements CanActivate {
    constructor(@Inject(TOKENS) private readonly tokens: TokenService) {}

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
        const [scheme, token] = request.headers.authorization?.split(' ') ?? [];

        const session = scheme === 'Bearer' && token ? await this.tokens.read(token) : null;
        if (!session) throw new UnauthorizedException('Missing, invalid or expired token');

        request.session = session;
        return true;
    }
}

/** What they may do. Comes after AuthGuard. */
@Injectable()
export class AdminGuard implements CanActivate {
    canActivate(context: ExecutionContext): boolean {
        const { session } = context.switchToHttp().getRequest<AuthenticatedRequest>();
        if (session?.role !== 'ADMIN') throw new ForbiddenException('Administrators only');
        return true;
    }
}

/** Counts requests per signed-in user, or per address before signing in. */
@Injectable()
export class UserThrottlerGuard extends ThrottlerGuard {
    protected async getTracker(request: Record<string, any>): Promise<string> {
        return request.session ? `user:${request.session.userId}` : `ip:${request.ip}`;
    }
}
