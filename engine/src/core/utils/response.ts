import { Response } from "express";

export interface ApiResponse<T> {
    success: boolean;
    data?: T;
    error?: {
        code: string;
        message: string;
        details?: any;
    };
    timestamp: string;
}

export function sendSuccess<T>(
    res: Response,
    statusCode: number = 200,
    data: T
): Response {
    const envelope: ApiResponse<T> = {
        success: true,
        data,
        timestamp: new Date().toISOString(),
    };
    return res.status(statusCode).json(envelope);
}


export function sendError(
    res: Response,
    statusCode: number = 500,
    code: string = 'INTERNAL_ERROR',
    message: string,
    details?: any
): Response {
    const envelope: ApiResponse<null> = {
        success: false,
        error: {
            code,
            message,
            ...(details ? { details } : {}),
        },
        timestamp: new Date().toISOString(),
    };
    return res.status(statusCode).json(envelope);
}