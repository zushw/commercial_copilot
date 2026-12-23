import * as argon2 from 'argon2';
import { PasswordHasher } from '../../../core/application/ports/out/AuthPorts';

/** Argon2id with the library's defaults: slow and memory-hungry on purpose. */
export class Argon2PasswordHasher implements PasswordHasher {
    hash(password: string): Promise<string> {
        return argon2.hash(password);
    }

    verify(hash: string, password: string): Promise<boolean> {
        return argon2.verify(hash, password);
    }
}
