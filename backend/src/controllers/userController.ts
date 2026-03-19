import { IncomingMessage, ServerResponse } from 'http';
import { authenticate } from '../middleware/authMiddleware';
import prisma from '../config/prisma';
import { sendJson } from '../utils/router';

export const getProfileHandler = async (req: IncomingMessage, res: ServerResponse) => {
  try {
    const userPayload = authenticate(req, res);
    if (!userPayload) return;

    const user = await prisma.user.findUnique({
      where: { id: userPayload.userId },
      select: { id: true, name: true, email: true, role: true, isEmailVerified: true, provider: true, createdAt: true },
    });

    if (!user) {
      return sendJson(res, 404, { error: 'User not found' });
    }

    sendJson(res, 200, { user });
  } catch (error) {
    sendJson(res, 500, { error: 'Failed to fetch profile' });
  }
};
