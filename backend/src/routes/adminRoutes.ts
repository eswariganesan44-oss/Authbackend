import { Router } from '../utils/router';
import { getAllUsersHandler } from '../controllers/adminController';

export const setupAdminRoutes = (router: Router) => {
  router.get('/api/admin/users', getAllUsersHandler);
};
