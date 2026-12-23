import { JwtService } from '@nestjs/jwt';
import { Session, TokenService } from '../../../core/application/ports/out/AuthPorts';

export class JwtTokenService implements TokenService {
    private jwt: JwtService;

    constructor(secret: string, expiresInSeconds = 15 * 60) {
        if (secret.length < 32) throw new Error('JWT_SECRET must have at least 32 characters.');
        this.jwt = new JwtService({
            secret,
            signOptions: { algorithm: 'HS256', expiresIn: expiresInSeconds },
            // Only the algorithm we sign with is accepted.
            verifyOptions: { algorithms: ['HS256'] },
        });
    }

    issue({ userId, role, managerId }: Session): Promise<string> {
        return this.jwt.signAsync({ sub: String(userId), role, managerId });
    }

    async read(token: string): Promise<Session | null> {
        try {
            const { sub, role, managerId } = await this.jwt.verifyAsync(token);
            return { userId: Number(sub), role, managerId };
        } catch {
            return null;
        }
    }
}
