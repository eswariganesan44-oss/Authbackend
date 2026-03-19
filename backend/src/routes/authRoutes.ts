import { Router } from '../utils/router';
import { registerHandler, loginHandler, refreshHandler, logoutHandler, verifyEmailHandler } from '../controllers/authController';
import { googleAuthHandler, googleCallbackHandler } from '../controllers/googleAuthController';

export const setupAuthRoutes = (router: Router) => {
  router.post('/api/auth/register', registerHandler);
  router.post('/api/auth/login', loginHandler);
  router.post('/api/auth/logout', logoutHandler);
  router.post('/api/auth/refresh', refreshHandler);
  router.get('/api/auth/verify-email', verifyEmailHandler);
  
  router.get('/api/auth/google', googleAuthHandler);
  router.get('/api/auth/google/callback', googleCallbackHandler);
};
