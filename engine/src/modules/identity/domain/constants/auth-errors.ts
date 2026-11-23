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
    INVALID_CREDENTIALS: {
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password',
    },
    ACCOUNT_LOCKED: {
        code: 'ACCOUNT_LOCKED',
        message: 'Your account has been locked due to too many failed login attempts. Please contact support to unlock your account.',
    },
} as const;