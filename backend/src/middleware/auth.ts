import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { ENV } from '../config/env';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: 'admin' | 'tenant';
  tenantId: string | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function signToken(user: AuthUser): string {
  if (!ENV.JWT_SECRET) {
    throw new Error('JWT_SECRET is not configured');
  }
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      tenantId: user.tenantId,
    },
    ENV.JWT_SECRET,
    { expiresIn: ENV.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'] }
  );
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({
      error: 'Authentication required',
      detail: 'Provide a valid Bearer JWT in the Authorization header.',
    });
    return;
  }

  const token = header.slice(7).trim();
  try {
    const payload = jwt.verify(token, ENV.JWT_SECRET) as jwt.JwtPayload;
    req.user = {
      id: String(payload.sub),
      email: String(payload.email),
      fullName: String(payload.fullName),
      role: payload.role === 'admin' ? 'admin' : 'tenant',
      tenantId: payload.tenantId ? String(payload.tenantId) : null,
    };
    next();
  } catch {
    res.status(401).json({
      error: 'Invalid or expired token',
      detail: 'Please sign in again.',
    });
  }
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  if (req.user.role !== 'admin') {
    res.status(403).json({
      error: 'Forbidden',
      detail: 'Only cluster administrators can perform this action.',
    });
    return;
  }
  next();
}
