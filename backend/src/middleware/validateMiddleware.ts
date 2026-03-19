import { ServerResponse } from 'http';
import { sendJson } from '../utils/router';

export const validateBody = (res: ServerResponse, body: any, requiredFields: string[]): boolean => {
  const missing = requiredFields.filter(field => !body || body[field] === undefined || body[field] === '');
  if (missing.length > 0) {
    sendJson(res, 400, { error: `Missing required fields: ${missing.join(', ')}` });
    return false;
  }
  return true;
};
