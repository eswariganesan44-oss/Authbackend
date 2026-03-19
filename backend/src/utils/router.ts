import { IncomingMessage, ServerResponse } from 'http';
import * as url from 'url';

type Handler = (req: IncomingMessage, res: ServerResponse) => void | Promise<void>;

interface Route {
  method: string;
  path: string;
  handler: Handler;
}

export class Router {
  private routes: Route[] = [];

  public get(path: string, handler: Handler) {
    this.routes.push({ method: 'GET', path, handler });
  }

  public post(path: string, handler: Handler) {
    this.routes.push({ method: 'POST', path, handler });
  }

  public put(path: string, handler: Handler) {
    this.routes.push({ method: 'PUT', path, handler });
  }

  public delete(path: string, handler: Handler) {
    this.routes.push({ method: 'DELETE', path, handler });
  }

  private matchRoute(routePath: string, requestPath: string): Record<string, string> | null {
    const routeParts = routePath.split('/');
    const reqParts = requestPath.split('/');
    if (routeParts.length !== reqParts.length) return null;

    const params: Record<string, string> = {};
    for (let i = 0; i < routeParts.length; i++) {
      if (routeParts[i].startsWith(':')) {
        params[routeParts[i].slice(1)] = reqParts[i];
      } else if (routeParts[i] !== reqParts[i]) {
        return null;
      }
    }
    return params;
  }

  public handle(req: IncomingMessage, res: ServerResponse) {
    if (!req.url || !req.method) {
      res.writeHead(400);
      return res.end();
    }

    const reqUrl = url.parse(req.url, true);
    const pathname = reqUrl.pathname || '/';

    // Enable CORS
    res.setHeader('Access-Control-Allow-Origin', process.env.FRONTEND_URL || 'http://localhost:5174');
    res.setHeader('Access-Control-Allow-Methods', 'OPTIONS, GET, POST, PUT, DELETE');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Credentials', 'true');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      return res.end();
    }

    for (const route of this.routes) {
      if (route.method !== req.method) continue;
      const params = this.matchRoute(route.path, pathname);
      if (params) {
        (req as any).params = params;
        Promise.resolve(route.handler(req, res)).catch(error => {
          console.error('Route error:', error);
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Internal Server Error' }));
        });
        return;
      }
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Route Not Found' }));
  }
}

// Utility to parse JSON body
export const parseBody = (req: IncomingMessage): Promise<any> => {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk: Buffer) => {
      body += chunk.toString();
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (error) {
        reject(error);
      }
    });
  });
};

export const sendJson = (res: ServerResponse, statusCode: number, data: any) => {
  res.writeHead(statusCode, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data));
};
