/**
 * Image Processor API Server
 *
 * LEARNING NOTES:
 * This is the entry point of our Express application.
 * Express is a minimal, flexible Node.js web framework.
 *
 * Application flow:
 * 1. Import dependencies
 * 2. Create Express app
 * 3. Configure middleware (CORS, JSON parsing, static files)
 * 4. Mount routes
 * 5. Add error handling
 * 6. Start server
 */

import express, { Express, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import imageRoutes from './routes/images';

// ========================================
// Create Express Application
// ========================================

/**
 * express() creates an Express application.
 * This is the main object we'll configure and add routes to.
 */
const app: Express = express();

/**
 * Port to listen on.
 * process.env.PORT allows overriding via environment variable.
 * Default is 3001 (using 3001 to avoid conflict with other dev servers on 3000).
 */
const PORT = process.env.PORT || 3001;

// ========================================
// Create Required Directories
// ========================================

/**
 * Ensure upload and output directories exist.
 * These are created at server startup so we don't get errors when saving files.
 */
const UPLOADS_DIR = path.join(process.cwd(), 'uploads');
const OUTPUT_DIR = path.join(process.cwd(), 'output');

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  console.log('Created uploads directory');
}

if (!fs.existsSync(OUTPUT_DIR)) {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  console.log('Created output directory');
}

// ========================================
// Configure Middleware
// ========================================

/**
 * CORS (Cross-Origin Resource Sharing)
 *
 * By default, browsers block requests from different origins for security.
 * CORS middleware allows us to specify which origins can access our API.
 *
 * For development, we allow all origins. In production, you'd restrict this.
 */
app.use(cors());

/**
 * JSON Body Parser
 *
 * Parses incoming JSON requests and puts the data in req.body.
 * Example: POST with { "name": "value" } -> req.body.name === "value"
 */
app.use(express.json());

/**
 * URL-Encoded Body Parser
 *
 * Parses form data (Content-Type: application/x-www-form-urlencoded).
 * 'extended: true' allows for rich objects and arrays.
 */
app.use(express.urlencoded({ extended: true }));

/**
 * Static File Serving
 *
 * Serves files from the 'public' directory at the root URL.
 * Example: public/index.html -> http://localhost:3001/index.html
 * Example: public/style.css -> http://localhost:3001/style.css
 *
 * This is how we serve our UI files.
 */
app.use(express.static(path.join(process.cwd(), 'public')));

/**
 * Serve output files
 *
 * Makes processed images accessible at /output/filename.ext
 * This allows downloading processed images directly.
 */
app.use('/output', express.static(OUTPUT_DIR));

// ========================================
// Mount Routes
// ========================================

/**
 * Health check endpoint
 *
 * Simple endpoint to verify the server is running.
 * Useful for monitoring and load balancers.
 */
app.get('/health', (req: Request, res: Response) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
  });
});

/**
 * API Routes
 *
 * All image processing routes are mounted at /api
 * Example: /api/process, /api/info, /api/outputs
 */
app.use('/api', imageRoutes);

/**
 * Serve UI for root path
 *
 * When user visits http://localhost:3001/, serve the HTML UI.
 */
app.get('/', (req: Request, res: Response) => {
  res.sendFile(path.join(process.cwd(), 'public', 'index.html'));
});

// ========================================
// Error Handling
// ========================================

/**
 * Global Error Handler
 *
 * Express error handlers have 4 parameters: (err, req, res, next)
 * This catches any errors thrown in route handlers.
 *
 * Always put error handlers LAST, after all other middleware and routes.
 */
app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
  console.error('Error:', err.message);

  // Handle multer errors (file upload issues)
  if (err.message.includes('Invalid file type')) {
    res.status(400).json({
      success: false,
      error: err.message,
    });
    return;
  }

  // Handle file size limit
  if (err.message.includes('File too large')) {
    res.status(400).json({
      success: false,
      error: 'File too large. Maximum size is 50MB.',
    });
    return;
  }

  // Generic error response
  res.status(500).json({
    success: false,
    error: 'Internal server error. Please try again.',
  });
});

/**
 * 404 Handler
 *
 * Catches requests to undefined routes.
 */
app.use((req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    error: `Route not found: ${req.method} ${req.path}`,
  });
});

// ========================================
// Start Server
// ========================================

/**
 * Start listening for requests
 *
 * The callback runs when the server is ready.
 */
app.listen(PORT, () => {
  console.log('');
  console.log('='.repeat(50));
  console.log('  Image Processor API');
  console.log('='.repeat(50));
  console.log('');
  console.log(`  Server running at: http://localhost:${PORT}`);
  console.log(`  UI available at:   http://localhost:${PORT}`);
  console.log(`  API endpoint:      http://localhost:${PORT}/api/process`);
  console.log('');
  console.log('  Output folder:     ./output/');
  console.log('');
  console.log('='.repeat(50));
  console.log('');
});
