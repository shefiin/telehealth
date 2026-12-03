import { Request, Response, NextFunction } from "express";
import { redis } from "@core/database/redis";
import { sendError } from "@core/utils/response";
import { logger } from "@core/logger/logger";



const TOKEN_BUCKET_LUA = `
    local key = KEYS[1]
    local capacity = tonumber(ARGV[1])
    local refillRate = tonumber(ARGV[2])
    local now = tonumber(ARGV[3])
    local ttl = tonumber(ARGV[4])

    local data = redis.call('HMGET', key, 'tokens', 'last_refill')
    local tokens = tonumber(data[1])
    local lastRefill = tonumber(data[2])

    if tokens == nil then
        tokens = capacity
        lastRefill = now
    else
        local elapsed = math.max(0, now - lastRefill)
        tokens = math.min(capacity, tokens + (elapsed * refillRate))
        lastRefill = now
    end

    local allowed = 0
    if tokens >= 1 then
        tokens = tokens - 1
        allowed = 1
    end

    redis.call('HSET', key, 'tokens', tokens, 'last_refill', lastRefill)
    redis.call('EXPIRE', key, ttl)

    return { allowed, math.floor(tokens) }
`;


interface RateLimitOptions {
    prefix: string;
    capacity: number;
    refillRatePerSecond: number;
    ttlSeconds: number;
    keyGenerator?: (req: Request) => string;
}


export const createRateLimiter = (options: RateLimitOptions) => {
    return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        const identifier = options.keyGenerator
            ? options.keyGenerator(req)
            : (req.ip || 'unkown');
        const key = `ratelimit:${options.prefix}:${identifier}`;
        const nowSeconds = Math.floor(Date.now() / 1000);

        try {
            const [allowed, remaining] = (await redis.eval(
                TOKEN_BUCKET_LUA,
                1,
                key,
                options.capacity,
                options.refillRatePerSecond,
                nowSeconds,
                options.ttlSeconds
            )) as [number, number];

            res.setHeader('X-RateLimit-Limit', options.capacity);
            res.setHeader('X-RateLimit-Remaining', remaining);

            if (allowed === 0) {
                const retryAfterSeconds = Math.ceil(1 / options.refillRatePerSecond);
                res.setHeader('Retry-After', retryAfterSeconds);
                sendError(res, 429, 'RATE_LIMIT_EXCEEDED', 'Too many requests. Please try again later.')
                return;
            }
            next();
        } catch (err) {
            logger.error({ err }, '[RateLimiter] Redis error, failing open');
            next();
        }
    }
}