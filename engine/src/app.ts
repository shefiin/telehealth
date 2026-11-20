import express, { Application, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import { query } from './core/database/connection';
import authRouter from './modules/identity/presentation/routes/auth.routes';
import { AppError } from './core/errors/app-error';
import { sendError } from './core/utils/response';
import { logger } from './core/logger/logger';


const app: Application = express();

app.use(cors());

app.use(express.json());

app.get('/health', async (req: Request, res: Response) => {
  try {
    const dbResult = await query('SELECT NOW() as db_time');

    res.status(200).json({
      status: 'UP',
      timestamp: new Date().toISOString(),
      database: {
        status: 'CONNECTED',
        dbTime: dbResult.rows[0].db_time,
      },
    });
  } catch (error) {
    res.status(503).json({
      status: 'DOWN',
      timestamp: new Date().toISOString(),
      database: {
        status: 'DISCONNECTED',
        error: (error as Error).message,
      },
    });
  }
});


app.use('/api/v1/auth', authRouter);


app.use((req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: `Cannot ${req.method} ${req.originalUrl}`,
    },
  });
});


app.use((err: Error, req: Request, res: Response, next: NextFunction) => {

  if (err instanceof AppError) {
    sendError(res, err.statusCode, err.code, err.message);
    return;
  }
  logger.error({
    err,
    path: req.originalUrl,
    method: req.method,
    ip: req.ip,
  }, 'Unhandled server exception caught in global middleware');

  sendError(
    res,
    500,
    'INTERNAL_SERVER_ERROR',
    process.env.NODE_ENV === 'production' ? 'An unexpected error occurred' : err.message
  );
});

export default app;
