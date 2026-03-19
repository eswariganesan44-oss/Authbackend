import { IncomingMessage, ServerResponse } from 'http';
import { authenticate } from '../middleware/authMiddleware';
import { authorizeRole } from '../middleware/roleMiddleware';
import prisma from '../config/prisma';
import { sendJson } from '../utils/router';

export const getAllUsersHandler = async (req: IncomingMessage, res: ServerResponse) => {
  try {
    const userPayload = authenticate(req, res);
    if (!userPayload) return;

    if (!authorizeRole(res, userPayload, 'admin')) return;

    const users = await prisma.user.findMany({
      select: { id: true, name: true, email: true, role: true, isEmailVerified: true, provider: true, createdAt: true },
    });

    sendJson(res, 200, { users });
  } catch (error) {
    sendJson(res, 500, { error: 'Failed to fetch users' });
  }
};
