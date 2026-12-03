import express, { ErrorRequestHandler } from 'express';
import multer from 'multer';
import path from 'path';
import { HttpError } from './httpError';
import { createAccessMiddleware } from './middleware/access';
import imageRoutes, { downloadOutput } from './routes/images';

const handleError: ErrorRequestHandler = (error, req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  if (error instanceof HttpError) {
    res.status(error.status).json({ success: false, error: error.message });
    return;
  }
  if (error instanceof multer.MulterError) {
    const tooLarge = error.code === 'LIMIT_FILE_SIZE';
    res.status(tooLarge ? 413 : 400).json({
      success: false,
      error: tooLarge ? 'File too large. Maximum size is 50MB.' : error.message,
    });
    return;
  }

  console.error('Error:', error.message);
  res.status(500).json({ success: false, error: 'Internal server error. Please try again.' });
};

interface AppOptions {
  host?: string;
  users?: string;
  directory?: string;
}

export function createApp({
  host = '127.0.0.1',
  users,
  directory = process.cwd(),
}: AppOptions = {}) {
  const app = express();
  const access = createAccessMiddleware(host, path.resolve(directory, 'output'), users);
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff');
    next();
  });

  app.get('/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  app.use(access);
  app.get('/output/:filename', downloadOutput);
  app.use('/api', imageRoutes);
  app.use(express.static(path.join(directory, 'public')));
  app.use((req, res) => {
    res.status(404).json({ success: false, error: 'Route not found.' });
  });
  app.use(handleError);
  return app;
}

if (require.main === module) {
  const host = process.env.HOST || '127.0.0.1';
  const port = Number(process.env.PORT ?? 3001);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error('PORT must be an integer from 0 to 65535.');
  }

  const app = createApp({ host, users: process.env.IMAGE_USERS });
  const server = app.listen(port, host, () => {
    const address = server.address();
    const browserHost = host.includes(':') ? '[' + host + ']' : host;
    const boundPort = typeof address === 'object' && address ? address.port : port;
    console.log('Image Processor listening on http://' + browserHost + ':' + boundPort);
  });
}
