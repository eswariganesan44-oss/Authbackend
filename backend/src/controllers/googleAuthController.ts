import { IncomingMessage, ServerResponse } from 'http';
import * as url from 'url';
import client from '../config/passport';
import { registerUser } from '../services/authService';
import { createRefreshToken } from '../services/tokenService';
import { generateAccessToken } from '../utils/jwt';
import crypto from 'crypto';
import prisma from '../config/prisma';

export const googleAuthHandler = async (req: IncomingMessage, res: ServerResponse) => {
  const authorizeUrl = client.generateAuthUrl({
    access_type: 'offline',
    scope: ['https://www.googleapis.com/auth/userinfo.profile', 'https://www.googleapis.com/auth/userinfo.email'],
    prompt: 'consent'
  });

  res.writeHead(302, { Location: authorizeUrl });
  res.end();
};

export const googleCallbackHandler = async (req: IncomingMessage, res: ServerResponse) => {
  try {
    const reqUrl = url.parse(req.url || '', true);
    const code = reqUrl.query.code as string;

    if (!code) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Authorization code missing' }));
      return;
    }

    const { tokens } = await client.getToken(code);
    const ticket = await client.verifyIdToken({
      idToken: tokens.id_token!,
      audience: process.env.GOOGLE_CLIENT_ID,
    });

    const payload = ticket.getPayload();
    if (!payload?.email) throw new Error('No email found in Google profile');

    let user = await prisma.user.findUnique({ where: { email: payload.email } });

    if (!user) {
      // Auto-register first time
      user = await registerUser(payload.name || 'Google User', payload.email, undefined, 'google');
    } else if (user.provider !== 'google') {
      // Link Google to existing local account and verify email
      user = await prisma.user.update({
        where: { id: user.id },
        data: { isEmailVerified: true },
      });
    }

    const accessToken = generateAccessToken(user.id, user.role);
    const rawRefreshToken = crypto.randomBytes(40).toString('hex');
    await createRefreshToken(user.id, rawRefreshToken);

    const cookieStr = `refreshToken=${encodeURIComponent(rawRefreshToken)}; HttpOnly; Path=/; Max-Age=604800; SameSite=Lax`;
    res.setHeader('Set-Cookie', cookieStr);

    // Redirect to frontend - access token will be obtained via silent refresh using the cookie
    // (avoid exposing tokens in URL query strings for security)
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5174';
    res.writeHead(302, { Location: `${frontendUrl}/dashboard?g_success=true` });
    res.end();

  } catch (error: any) {
    console.error('Google Auth Error:', error);
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5174';
    res.writeHead(302, { Location: `${frontendUrl}/login?error=GoogleAuthFailed` });
    res.end();
  }
};
