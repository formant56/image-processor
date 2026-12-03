import { createHash, timingSafeEqual } from 'crypto';
import path from 'path';
import { RequestHandler } from 'express';
import { HttpError } from '../httpError';

const loopbackHosts = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

function hash(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}

function readUsers(config: string | undefined): Map<string, Buffer> {
  const users = new Map<string, Buffer>();
  if (config === undefined) return users;

  const error = 'IMAGE_USERS must be a JSON object mapping usernames to non-empty passwords.';
  let decoded: unknown;
  try {
    decoded = JSON.parse(config);
  } catch {
    throw new Error(error);
  }
  if (!decoded || typeof decoded !== 'object' || Array.isArray(decoded)) {
    throw new Error(error);
  }
  for (const [name, password] of Object.entries(decoded)) {
    if (!/^[a-zA-Z0-9._-]{1,64}$/.test(name) || typeof password !== 'string' || password.length === 0) {
      throw new Error(error);
    }
    users.set(name, hash(password));
  }
  if (users.size === 0) throw new Error(error);
  return users;
}

function originMatchesHost(origin: string, host: string | undefined): boolean {
  try {
    const url = new URL(origin);
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.host === host?.toLowerCase();
  } catch {
    return false;
  }
}

export function createAccessMiddleware(host: string, outputDirectory: string, config?: string): RequestHandler {
  const users = readUsers(config);
  if (users.size === 0 && !loopbackHosts.has(host.toLowerCase())) {
    throw new Error('Configure IMAGE_USERS before listening on a non-loopback HOST.');
  }

  return (req, res, next) => {
    // A public site must not be able to use a loopback server through a rebound hostname.
    if (users.size === 0 && !loopbackHosts.has(req.hostname?.toLowerCase())) {
      throw new HttpError(403, 'Use a loopback hostname to access the local server.');
    }

    const origin = req.get('origin');
    if (req.method !== 'GET' && req.method !== 'HEAD' && origin && !originMatchesHost(origin, req.get('host'))) {
      throw new HttpError(403, 'Use the image processor from its own origin.');
    }

    if (users.size === 0) {
      res.locals.outputDirectory = outputDirectory;
      next();
      return;
    }

    res.set('Cache-Control', 'private, no-store');
    const credentials = /^Basic (\S+)$/i.exec(req.get('authorization') ?? '');
    const decoded = credentials ? Buffer.from(credentials[1], 'base64').toString('utf8') : '';
    const separator = decoded.indexOf(':');
    const username = separator === -1 ? '' : decoded.slice(0, separator);
    const expected = users.get(username);
    const matches = timingSafeEqual(expected ?? Buffer.alloc(32), hash(decoded.slice(separator + 1)));
    if (!expected || !matches) {
      res.set('WWW-Authenticate', 'Basic realm="Image Processor", charset="UTF-8"');
      throw new HttpError(401, 'Sign in to access the image processor.');
    }

    res.locals.outputDirectory = path.join(outputDirectory, 'owners', hash(username).toString('hex'));
    next();
  };
}
