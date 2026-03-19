import { IncomingMessage, ServerResponse } from 'http';
import { verifyToken } from '../utils/jwt';

export interface UserPayload {
  userId: string;
  role: string;
}

export const authenticate = (req: IncomingMessage, res: ServerResponse): UserPayload | null => {
  const authHeader = req.headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.writeHead(401, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Unauthorized: Missing or invalid token' }));
    return null;
  }

  const token = authHeader.substring(7);
  try {
    const payload = verifyToken(token) as UserPayload;
    return payload; // { userId, role }
  } catch (error) {
    res.writeHead(401, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Unauthorized: Invalid token' }));
    return null;
  }
};
