/**
 * File Upload Middleware using Multer
 *
 * LEARNING NOTES:
 * Multer is a Node.js middleware for handling multipart/form-data,
 * which is primarily used for uploading files.
 *
 * How it works:
 * 1. Client sends POST request with Content-Type: multipart/form-data
 * 2. Multer parses the request and extracts files
 * 3. Files can be stored in memory (buffer) or on disk
 * 4. File info is attached to req.file or req.files
 *
 * We use memory storage (buffer) because:
 * - Sharp can process buffers directly
 * - No temp files to clean up
 * - Faster for small/medium images
 * - Good for our use case (process and save to output folder)
 */

import multer, { FileFilterCallback } from 'multer';
import { Request } from 'express';

/**
 * Configure multer for memory storage
 *
 * Memory storage keeps the file as a Buffer in memory.
 * This is efficient for image processing since Sharp works with buffers.
 *
 * Alternative: diskStorage would save files to disk first, then we'd read them.
 * Memory storage skips that step.
 */
const storage = multer.memoryStorage();

/**
 * File filter - only accept image files
 *
 * This prevents users from uploading non-image files.
 * We check the MIME type which is set by the browser based on file extension.
 *
 * Note: This is basic validation. For production, you might also want to
 * check the actual file contents (magic bytes) for better security.
 */
const fileFilter = (
  req: Request,
  file: Express.Multer.File,
  callback: FileFilterCallback
): void => {
  // Allowed image MIME types
  const allowedTypes = [
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
    'image/avif',
    'image/gif',
    'image/tiff',
  ];

  if (allowedTypes.includes(file.mimetype)) {
    // Accept the file
    callback(null, true);
  } else {
    // Reject the file
    callback(new Error(`Invalid file type: ${file.mimetype}. Only images are allowed.`));
  }
};

/**
 * Create the multer upload middleware
 *
 * Configuration:
 * - storage: Where to store files (memory)
 * - fileFilter: Which files to accept (images only)
 * - limits: Size limits to prevent abuse
 */
const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB max file size
    files: 10, // Max 10 files per request
  },
});

/**
 * Export different upload configurations:
 *
 * - single('image'): Expect one file in field named 'image'
 * - array('images', 10): Expect multiple files in field 'images' (max 10)
 * - any(): Accept any field name (more flexible but less secure)
 */
export const uploadSingle = upload.single('image');
export const uploadMultiple = upload.array('images', 10);

export default upload;
