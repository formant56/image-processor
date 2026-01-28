/**
 * Image Processing API Routes
 *
 * LEARNING NOTES:
 * Express Router allows you to group related routes together.
 * This keeps your code organized - all image-related routes in one file.
 *
 * Route structure:
 * - POST /api/process - Main endpoint to process images
 * - POST /api/info - Get image metadata
 * - GET /api/outputs - List processed images
 */

import { Router, Request, Response, NextFunction } from 'express';
import { uploadSingle } from '../middleware/upload';
import { processImage, getImageInfo } from '../services/imageService';
import { ProcessingOperations } from '../types';
import fs from 'fs';
import path from 'path';

const router = Router();

/**
 * POST /api/process
 *
 * Main image processing endpoint.
 * Accepts:
 * - image: File upload (multipart/form-data)
 * - operations: JSON string with processing options
 *
 * Example operations:
 * {
 *   "resize": { "width": 800, "height": 600, "fit": "cover" },
 *   "convert": { "format": "webp", "quality": 80 },
 *   "stripMetadata": true
 * }
 */
router.post(
  '/process',
  uploadSingle,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      // Check if file was uploaded
      if (!req.file) {
        res.status(400).json({
          success: false,
          error: 'No image file provided. Please upload an image.',
        });
        return;
      }

      // Parse operations from request body
      // Operations come as a JSON string in the 'operations' field
      let operations: ProcessingOperations = {};

      if (req.body.operations) {
        try {
          // Handle both string (from form) and object (from JSON body)
          operations =
            typeof req.body.operations === 'string'
              ? JSON.parse(req.body.operations)
              : req.body.operations;
        } catch (parseError) {
          res.status(400).json({
            success: false,
            error: 'Invalid operations JSON. Please check the format.',
          });
          return;
        }
      }

      // Process the image
      // req.file.buffer contains the uploaded file data
      // req.file.originalname is the original filename
      const result = await processImage(
        req.file.buffer,
        req.file.originalname,
        operations
      );

      res.json(result);
    } catch (error) {
      next(error);
    }
  }
);

/**
 * POST /api/info
 *
 * Get metadata about an uploaded image without processing it.
 * Useful for previewing image dimensions before deciding on operations.
 */
router.post(
  '/info',
  uploadSingle,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.file) {
        res.status(400).json({
          success: false,
          error: 'No image file provided.',
        });
        return;
      }

      const info = await getImageInfo(req.file.buffer, req.file.originalname);

      res.json({
        success: true,
        info,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/outputs
 *
 * List all processed images in the output folder.
 * Returns filename, size, and creation time for each file.
 */
router.get(
  '/outputs',
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const outputDir = path.join(process.cwd(), 'output');

      // Check if output directory exists
      if (!fs.existsSync(outputDir)) {
        res.json({
          success: true,
          files: [],
        });
        return;
      }

      // Read directory contents
      const files = fs.readdirSync(outputDir);

      // Get file info for each
      const fileInfos = files
        .filter((file) => !file.startsWith('.')) // Ignore hidden files
        .map((file) => {
          const filePath = path.join(outputDir, file);
          const stats = fs.statSync(filePath);
          return {
            name: file,
            size: stats.size,
            created: stats.birthtime,
            path: `/output/${file}`,
          };
        })
        .sort((a, b) => b.created.getTime() - a.created.getTime()); // Newest first

      res.json({
        success: true,
        files: fileInfos,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * DELETE /api/outputs/:filename
 *
 * Delete a processed image from the output folder.
 */
router.delete(
  '/outputs/:filename',
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const filename = req.params.filename as string;
      const filePath = path.join(process.cwd(), 'output', filename);

      // Security: Prevent path traversal
      if (filename.includes('..') || filename.includes('/')) {
        res.status(400).json({
          success: false,
          error: 'Invalid filename.',
        });
        return;
      }

      if (!fs.existsSync(filePath)) {
        res.status(404).json({
          success: false,
          error: 'File not found.',
        });
        return;
      }

      fs.unlinkSync(filePath);

      res.json({
        success: true,
        message: `Deleted ${filename}`,
      });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
