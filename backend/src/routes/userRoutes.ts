import { Router } from '../utils/router';
import { getProfileHandler } from '../controllers/userController';

export const setupUserRoutes = (router: Router) => {
  router.get('/api/users/profile', getProfileHandler);
};
