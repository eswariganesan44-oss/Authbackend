import { IncomingMessage, ServerResponse } from 'http';
import { parseBody, sendJson } from '../utils/router';
import { authenticate } from '../middleware/authMiddleware';
import { authorizeRole } from '../middleware/roleMiddleware';
import { validateBody } from '../middleware/validateMiddleware';
import prisma from '../config/prisma';

// GET /api/books - Any authenticated user can view all books
export const getAllBooksHandler = async (req: IncomingMessage, res: ServerResponse) => {
  try {
    const userPayload = authenticate(req, res);
    if (!userPayload) return;

    const books = await prisma.book.findMany({
      orderBy: { createdAt: 'desc' },
    });

    sendJson(res, 200, { books });
  } catch (error) {
    sendJson(res, 500, { error: 'Failed to fetch books' });
  }
};

// GET /api/books/:id - Any authenticated user can view a book
export const getBookByIdHandler = async (req: IncomingMessage, res: ServerResponse) => {
  try {
    const userPayload = authenticate(req, res);
    if (!userPayload) return;

    const { id } = (req as any).params;

    const book = await prisma.book.findUnique({ where: { id } });
    if (!book) {
      return sendJson(res, 404, { error: 'Book not found' });
    }

    sendJson(res, 200, { book });
  } catch (error) {
    sendJson(res, 500, { error: 'Failed to fetch book' });
  }
};

// POST /api/books - Admin only
export const createBookHandler = async (req: IncomingMessage, res: ServerResponse) => {
  try {
    const userPayload = authenticate(req, res);
    if (!userPayload) return;
    if (!authorizeRole(res, userPayload, 'admin')) return;

    const body = await parseBody(req);
    if (!validateBody(res, body, ['title', 'author'])) return;

    const book = await prisma.book.create({
      data: {
        title: body.title.trim(),
        author: body.author.trim(),
        description: body.description?.trim() || null,
        isbn: body.isbn?.trim() || null,
        genre: body.genre?.trim() || null,
        publishedAt: body.publishedAt || null,
      },
    });

    sendJson(res, 201, { message: 'Book created successfully', book });
  } catch (error: any) {
    if (error.code === 'P2002') {
      return sendJson(res, 400, { error: 'A book with this ISBN already exists' });
    }
    sendJson(res, 500, { error: 'Failed to create book' });
  }
};

// PUT /api/books/:id - Admin only
export const updateBookHandler = async (req: IncomingMessage, res: ServerResponse) => {
  try {
    const userPayload = authenticate(req, res);
    if (!userPayload) return;
    if (!authorizeRole(res, userPayload, 'admin')) return;

    const { id } = (req as any).params;
    const body = await parseBody(req);

    const existing = await prisma.book.findUnique({ where: { id } });
    if (!existing) {
      return sendJson(res, 404, { error: 'Book not found' });
    }

    const book = await prisma.book.update({
      where: { id },
      data: {
        title: body.title?.trim() ?? existing.title,
        author: body.author?.trim() ?? existing.author,
        description: body.description !== undefined ? body.description?.trim() || null : existing.description,
        isbn: body.isbn !== undefined ? body.isbn?.trim() || null : existing.isbn,
        genre: body.genre !== undefined ? body.genre?.trim() || null : existing.genre,
        publishedAt: body.publishedAt !== undefined ? body.publishedAt || null : existing.publishedAt,
      },
    });

    sendJson(res, 200, { message: 'Book updated successfully', book });
  } catch (error: any) {
    if (error.code === 'P2002') {
      return sendJson(res, 400, { error: 'A book with this ISBN already exists' });
    }
    sendJson(res, 500, { error: 'Failed to update book' });
  }
};

// DELETE /api/books/:id - Admin only
export const deleteBookHandler = async (req: IncomingMessage, res: ServerResponse) => {
  try {
    const userPayload = authenticate(req, res);
    if (!userPayload) return;
    if (!authorizeRole(res, userPayload, 'admin')) return;

    const { id } = (req as any).params;

    const existing = await prisma.book.findUnique({ where: { id } });
    if (!existing) {
      return sendJson(res, 404, { error: 'Book not found' });
    }

    await prisma.book.delete({ where: { id } });
    sendJson(res, 200, { message: 'Book deleted successfully' });
  } catch (error) {
    sendJson(res, 500, { error: 'Failed to delete book' });
  }
};
