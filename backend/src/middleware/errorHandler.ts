import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';

export class AppError extends Error {
  statusCode: number;
  detail?: string;

  constructor(statusCode: number, message: string, detail?: string) {
    super(message);
    this.statusCode = statusCode;
    this.detail = detail;
  }
}

export function errorHandler(
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: err.message,
      ...(err.detail ? { detail: err.detail } : {}),
    });
    return;
  }

  if (err instanceof ZodError) {
    const firstIssue = err.issues[0];
    res.status(400).json({
      error: 'Validation error',
      detail: firstIssue ? `${firstIssue.path.join('.')}: ${firstIssue.message}` : err.message,
      issues: err.issues,
    });
    return;
  }

  const pgCode = (err as { code?: string }).code;
  if (pgCode === '22P02') {
    res.status(400).json({
      error: 'Invalid identifier format',
      detail: 'One of the supplied IDs is not a valid UUID.',
    });
    return;
  }
  if (pgCode === '23505') {
    res.status(409).json({
      error: 'Resource conflict',
      detail: 'A record with that unique value already exists.',
    });
    return;
  }

  console.error('[api] Unhandled error:', err);
  res.status(500).json({
    error: 'Internal server error',
    detail: process.env.NODE_ENV === 'production' ? undefined : err.message,
  });
}
