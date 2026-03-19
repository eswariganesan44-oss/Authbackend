import { Router } from '../utils/router';
import {
  getAllBooksHandler,
  getBookByIdHandler,
  createBookHandler,
  updateBookHandler,
  deleteBookHandler,
} from '../controllers/bookController';

export const setupBookRoutes = (router: Router) => {
  router.get('/api/books', getAllBooksHandler);           // All authenticated users
  router.get('/api/books/:id', getBookByIdHandler);       // All authenticated users
  router.post('/api/books', createBookHandler);            // Admin only
  router.put('/api/books/:id', updateBookHandler);         // Admin only
  router.delete('/api/books/:id', deleteBookHandler);      // Admin only
};
