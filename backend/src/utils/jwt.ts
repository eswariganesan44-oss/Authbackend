import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'super-secret-jwt-key';

export const generateAccessToken = (userId: string, role: string): string => {
    return jwt.sign({ userId, role }, JWT_SECRET, {
      expiresIn: '15m',
    });
};

export const verifyToken = (token: string): jwt.JwtPayload | string => {
  return jwt.verify(token, JWT_SECRET);
};
