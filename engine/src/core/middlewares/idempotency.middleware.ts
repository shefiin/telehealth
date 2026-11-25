import { redis } from "@core/database/redis";
import { Request, Response, NextFunction } from "express";


interface IdempotentResponse {
    status: number;
    body: unknown;
}


export const idempotency = async (
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> => {
    const idempotencyKey = req.headers['idempotency-key'] as string;

    if (!idempotencyKey) {
        return next();
    }

    const redisKey = `idempotency:${idempotencyKey}`;

    const cached = await redis.get(redisKey);

    if (cached) {
        if (cached === 'IN_PROGRESS') {
            res.status(409).json({
                status: 'error',
                code: 'CONCURRENT_REQUEST',
                message: 'A request with this idempotency key is currently in progress. Please wait.'
            });
            return;
        }
        const parsed = JSON.parse(cached) as IdempotentResponse;
        res.status(parsed.status).json(parsed.body);
        return;
    }

    await redis.set(redisKey, 'IN_PROGRESS', 'EX', 60);

    const originalJson = res.json.bind(res);

    res.json = (body: unknown): Response => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
            redis.set(
                redisKey,
                JSON.stringify({ status: res.statusCode, body }),
                'EX',
                86400
            );
        } else {
            redis.del(redisKey);
        }
        return originalJson(body);
    };

    next()
}
