import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Request } from 'express';
import { Viewer } from '../../../core/domain/entities/Viewer';

export type AuthenticatedRequest = Request & { viewer?: Viewer };

const DEMO_TOKENS: Record<string, Viewer> = {
    'token-gerente-silva': { managerId: '3', role: 'PORTFOLIO_MANAGER' },
    'token-admin': { managerId: 'ADMIN', role: 'ADMIN' },
};

@Injectable()
export class DemoTokenGuard implements CanActivate {
    canActivate(context: ExecutionContext): boolean {
        const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
        const [scheme, token] = request.headers.authorization?.split(' ') ?? [];

        if (scheme !== 'Bearer' || !token) throw new UnauthorizedException('Missing or invalid token');

        const viewer = DEMO_TOKENS[token];
        if (!viewer) throw new ForbiddenException('Invalid token credentials');

        request.viewer = viewer;
        return true;
    }
}
