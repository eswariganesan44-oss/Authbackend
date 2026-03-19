import prisma from '../config/prisma';
import crypto from 'crypto';

export const createEmailToken = async (userId: string) => {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

  await prisma.emailToken.create({
    data: {
      userId,
      token,
      expiresAt,
    },
  });

  return token;
};

export const verifyEmailToken = async (token: string) => {
  const emailToken = await prisma.emailToken.findUnique({
    where: { token },
    include: { user: true },
  });

  if (!emailToken) {
    return null;
  }

  if (emailToken.expiresAt < new Date()) {
    // Clean up expired token from DB
    await prisma.emailToken.delete({ where: { id: emailToken.id } });
    return null;
  }

  await prisma.user.update({
    where: { id: emailToken.userId },
    data: { isEmailVerified: true },
  });

  await prisma.emailToken.delete({ where: { id: emailToken.id } });

  return emailToken.user;
};

export const createRefreshToken = async (userId: string, token: string, expiresInDays: number = 7) => {
  const expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000);
  
  return await prisma.refreshToken.create({
    data: {
      userId,
      token,
      expiresAt,
    },
  });
};

export const deleteRefreshToken = async (token: string) => {
  try {
    await prisma.refreshToken.delete({ where: { token } });
  } catch (error) {
    // Token might not exist, ignore
  }
};
