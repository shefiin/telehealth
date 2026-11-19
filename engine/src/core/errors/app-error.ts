export class AppError extends Error {
    public readonly statusCode: number;
    public readonly code: string;

    constructor(message: string, statusCode: number = 500, code: string = 'INTERNAL_ERROR') {
        super(message);
        this.statusCode = statusCode;
        this.code = code;
        Error.captureStackTrace(this, this.constructor);
    }

}

export class BadRequestError extends AppError {
    constructor(message: string, code: string = 'BAD_REQUEST') {
        super(message, 400, code);
    }
}

export class UnauthorizedError extends AppError {
    constructor(message: string = 'Authentication required', code: string = 'UNAUTHORIZED') {
        super(message, 401, code);
    }
}

export class ForbiddenError extends AppError {
    constructor(message: string = 'You do not have permission to perform this action', code: string = 'FORBIDDEN') {
        super(message, 403, code);
    }
}

export class NotFoundError extends AppError {
    constructor(message: string, code: string = 'NOT_FOUND') {
        super(message, 404, code);
    }
}

export class ConflictError extends AppError {
    constructor(message: string, code: string = 'CONFLICT') {
        super(message, 409, code)
    }
}

export class ValidationError extends AppError {
    public readonly details?: any;
    constructor(message: string, details?: any, code: string = 'VALIDATION_ERROR') {
        super(message, 422, code);
        this.details = details;
    }
}