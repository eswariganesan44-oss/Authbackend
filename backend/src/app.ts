import { Router } from './utils/router';
import { setupAuthRoutes } from './routes/authRoutes';
import { setupUserRoutes } from './routes/userRoutes';
import { setupAdminRoutes } from './routes/adminRoutes';
import { setupBookRoutes } from './routes/bookRoutes';

const app = new Router();

setupAuthRoutes(app);
setupUserRoutes(app);
setupAdminRoutes(app);
setupBookRoutes(app);

export default app;
