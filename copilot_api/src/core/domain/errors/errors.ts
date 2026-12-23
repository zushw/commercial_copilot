/** A query the application will not run. The reason is for the log, not for the user. */
export class RefusedQueryError extends Error {
    constructor(reason: string) {
        super(`Security Violation: ${reason}.`);
    }
}

export class InvalidInputError extends Error {}

export class InvalidCredentialsError extends Error {
    constructor() {
        super('Invalid email or password');
    }
}

export class EmailTakenError extends Error {
    constructor() {
        super('This email is already registered');
    }
}
