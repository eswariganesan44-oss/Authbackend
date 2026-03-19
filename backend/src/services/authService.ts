import prisma from '../config/prisma';
import { hashPassword, comparePassword } from '../utils/hash';
import { generateAccessToken } from '../utils/jwt';
import { createEmailToken, createRefreshToken, deleteRefreshToken } from './tokenService';
import { sendVerificationEmail } from './emailService';
import crypto from 'crypto';

export const registerUser = async (name: string, email: string, password?: string, provider = 'local') => {
  const existingUser = await prisma.user.findUnique({ where: { email } });
  if (existingUser) {
    throw new Error('Email already in use');
  }

  const hashedPassword = password ? await hashPassword(password) : undefined;

  const user = await prisma.user.create({
    data: {
      name,
      email,
      password: hashedPassword,
      provider,
      isEmailVerified: provider === 'google',
    },
  });

  if (provider === 'local') {
    const token = await createEmailToken(user.id);
    // Ignore floating promise to prevent holding up response
    sendVerificationEmail(user.email, token).catch(console.error);
  }

  return user;
};

export const loginUser = async (email: string, password?: string) => {
  const user = await prisma.user.findUnique({ where: { email } });

  if (!user) {
    throw new Error('Invalid email or password');
  }

  if (!user.password) {
    throw new Error('This account uses Google sign-in. Please login with Google.');
  }

  if (!password || !(await comparePassword(password, user.password))) {
    throw new Error('Invalid email or password');
  }

  if (!user.isEmailVerified) {
    throw new Error('Please verify your email address before logging in');
  }

  const accessToken = generateAccessToken(user.id, user.role);
  
  const rawRefreshToken = crypto.randomBytes(40).toString('hex');
  await createRefreshToken(user.id, rawRefreshToken);

  return { user, accessToken, refreshToken: rawRefreshToken };
};

export const refreshTokens = async (refreshToken: string) => {
  const tokenRecord = await prisma.refreshToken.findUnique({
    where: { token: refreshToken },
    include: { user: true },
  });

  if (!tokenRecord || tokenRecord.expiresAt < new Date()) {
    if (tokenRecord) {
      await deleteRefreshToken(refreshToken);
    }
    throw new Error('Invalid or expired refresh token');
  }

  const accessToken = generateAccessToken(tokenRecord.user.id, tokenRecord.user.role);
  
  // Refresh Token Rotation
  await deleteRefreshToken(refreshToken);
  const newRawRefreshToken = crypto.randomBytes(40).toString('hex');
  await createRefreshToken(tokenRecord.user.id, newRawRefreshToken);

  return { accessToken, refreshToken: newRawRefreshToken };
};

export const logoutUser = async (refreshToken: string) => {
  await deleteRefreshToken(refreshToken);
};
