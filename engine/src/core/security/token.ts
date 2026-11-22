import { NotFoundError } from "@core/errors/app-error";
import { randomBytes, createHash } from "crypto";

export interface GeneratedToken {
    rawToken: string;
    tokenHash: string;
}

export function generateVerificationToken(): GeneratedToken {
    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(rawToken).digest('hex');
    return { rawToken, tokenHash };
}


export function hashToken(rawToken: string): string {
    return createHash('sha256').update(rawToken).digest('hex');
}