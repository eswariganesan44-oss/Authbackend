import { IncomingMessage, ServerResponse } from 'http';
import { parseBody, sendJson } from '../utils/router';
import { registerUser, loginUser, refreshTokens, logoutUser } from '../services/authService';
import { verifyEmailToken } from '../services/tokenService';
import { validateBody } from '../middleware/validateMiddleware';
import * as url from 'url';

// Extract cookies utility
const parseCookies = (req: IncomingMessage): Record<string, string> => {
  const list = req.headers.cookie;
  if (!list) return {};
  return list.split(';').reduce((acc: Record<string, string>, cookie: string) => {
    const [name, ...rest] = cookie.split('=');
    const value = rest.join('=').trim();
    if (!name || value === undefined) return acc;
    acc[name.trim()] = decodeURIComponent(value);
    return acc;
  }, {});
};

const setCookie = (res: ServerResponse, name: string, value: string, options: string[] = []) => {
  const cookieStr = `${name}=${encodeURIComponent(value)}; ${options.join('; ')}`;
  const existingCookies = res.getHeader('Set-Cookie') as string[] | string | undefined;
  if (existingCookies) {
    if (Array.isArray(existingCookies)) {
      res.setHeader('Set-Cookie', [...existingCookies, cookieStr]);
    } else {
      res.setHeader('Set-Cookie', [existingCookies, cookieStr]);
    }
  } else {
    res.setHeader('Set-Cookie', cookieStr);
  }
};

export const registerHandler = async (req: IncomingMessage, res: ServerResponse) => {
  try {
    const body = await parseBody(req);
    if (!validateBody(res, body, ['name', 'email', 'password'])) return;

    const user = await registerUser(body.name.trim(), body.email.trim().toLowerCase(), body.password);
    sendJson(res, 201, { message: 'Registration successful. Please check your email for verification.' });
  } catch (error: any) {
    sendJson(res, 400, { error: error.message || 'Registration failed' });
  }
};

export const loginHandler = async (req: IncomingMessage, res: ServerResponse) => {
  try {
    const body = await parseBody(req);
    if (!validateBody(res, body, ['email', 'password'])) return;

    const { user, accessToken, refreshToken } = await loginUser(body.email.trim().toLowerCase(), body.password);

    setCookie(res, 'refreshToken', refreshToken, ['HttpOnly', 'Path=/', 'Max-Age=604800', 'SameSite=Lax']);

    sendJson(res, 200, {
      message: 'Login successful',
      accessToken,
      user: { id: user.id, name: user.name, email: user.email, role: user.role }
    });
  } catch (error: any) {
    sendJson(res, 401, { error: error.message || 'Login failed' });
  }
};

export const refreshHandler = async (req: IncomingMessage, res: ServerResponse) => {
  try {
    const cookies = parseCookies(req);
    const refreshToken = cookies.refreshToken;

    if (!refreshToken) {
      return sendJson(res, 401, { error: 'No refresh token provided' });
    }

    const tokens = await refreshTokens(refreshToken);

    setCookie(res, 'refreshToken', tokens.refreshToken, ['HttpOnly', 'Path=/', 'Max-Age=604800', 'SameSite=Lax']);

    sendJson(res, 200, { accessToken: tokens.accessToken });
  } catch (error: any) {
    sendJson(res, 401, { error: 'Invalid or expired refresh token' });
  }
};

export const logoutHandler = async (req: IncomingMessage, res: ServerResponse) => {
  try {
    const cookies = parseCookies(req);
    const refreshToken = cookies.refreshToken;

    if (refreshToken) {
      await logoutUser(refreshToken);
    }

    setCookie(res, 'refreshToken', '', ['HttpOnly', 'Path=/', 'Max-Age=0', 'SameSite=Lax']);
    sendJson(res, 200, { message: 'Logged out successfully' });
  } catch (error) {
    sendJson(res, 500, { error: 'Logout failed' });
  }
};

export const verifyEmailHandler = async (req: IncomingMessage, res: ServerResponse) => {
  try {
    const reqUrl = url.parse(req.url || '', true);
    const token = reqUrl.query.token as string;

    if (!token) {
      return sendJson(res, 400, { error: 'Missing token' });
    }

    const user = await verifyEmailToken(token);
    if (!user) {
      return sendJson(res, 400, { error: 'Invalid or expired token' });
    }

    sendJson(res, 200, { message: 'Email verified successfully. You can now log in.' });
  } catch (error) {
    sendJson(res, 500, { error: 'Verification failed' });
  }
};
