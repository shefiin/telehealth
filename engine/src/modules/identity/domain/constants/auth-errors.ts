export const AUTH_ERRORS = {
    TOKEN_REQUIRED: {
        code: 'TOKEN_REQUIRED',
        message: 'Verification token is required',
    },
    TOKEN_INVALID_OR_EXPIRED: {
        code: 'TOKEN_INVALID_OR_EXPIRED',
        message: 'Invalid or expired verification token',
    },
    EMAIL_ALREADY_EXISTS: {
        code: 'EMAIL_ALREADY_EXISTS',
        message: 'A user with this email address already exists',
    },
} as const;