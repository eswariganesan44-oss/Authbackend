import { ServerResponse } from 'http';
import { UserPayload } from './authMiddleware';

export const authorizeRole = (res: ServerResponse, userPayload: UserPayload | null, requiredRole: string): boolean => {
  if (!userPayload || userPayload.role !== requiredRole) {
    res.writeHead(403, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Forbidden: Insufficient permissions' }));
    return false;
  }
  return true;
};
