import { logger } from "@core/logger/logger";
import Redis from "ioredis";

export const redis = new Redis({
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379', 10),
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    commandTimeout: 500,
});

redis.on('connect', () => {
    logger.info({ event: 'REDIS_CONNECTED' }, 'Connected to Redis');
});

redis.on('error', (err) => {
    logger.error({ err }, '[Redis Error]: Unexpected error on Redis client');
});