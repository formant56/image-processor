/**
 * Image Processing Service using Sharp
 *
 * LEARNING NOTES:
 * Sharp is a high-performance Node.js image processing library.
 * It uses libvips under the hood, which is much faster than ImageMagick.
 *
 * KEY CONCEPT: Pipeline Pattern
 * Sharp operations are chained on a single instance. This is crucial for performance
 * because Sharp optimizes the pipeline internally - there's only ONE decode and
 * ONE encode cycle, no matter how many operations you chain.
 *
 * Example:
 *   sharp(input)
 *     .resize(800)      // chained
 *     .rotate(90)       // chained
 *     .webp()           // chained
 *     .toBuffer()       // single output
 *
 * This is much faster than processing each operation separately.
 */

import sharp, { Sharp } from 'sharp';
import path from 'path';
import fs from 'fs';
import {
  ProcessingOperations,
  ResizeOptions,
  CropOptions,
  RotateOptions,
  FlipOptions,
  ExtractOptions,
  ConvertOptions,
  ImageInfo,
  ProcessingResult,
} from '../types';

// Output directory for processed images
const OUTPUT_DIR = path.join(process.cwd(), 'output');

/**
 * Get information about an image
 * Uses Sharp's metadata() method to read image properties without fully decoding
 */
export async function getImageInfo(
  input: Buffer | string,
  filename: string
): Promise<ImageInfo> {
  const metadata = await sharp(input).metadata();

  // Get file size
  let size: number;
  if (Buffer.isBuffer(input)) {
    size = input.length;
  } else {
    const stats = fs.statSync(input);
    size = stats.size;
  }

  return {
    name: filename,
    size,
    width: metadata.width || 0,
    height: metadata.height || 0,
    format: metadata.format || 'unknown',
  };
}

/**
 * Main processing function
 *
 * IMPORTANT: Only applies operations that are specified in the operations object.
 * If an operation is not included, the original image property is preserved.
 *
 * Operations are applied in this order:
 * 1. Resize (changes dimensions)
 * 2. Crop (cuts out a region)
 * 3. Rotate (rotates by angle)
 * 4. Flip (mirrors horizontally/vertically)
 * 5. Extract (extracts a region - similar to crop)
 * 6. Strip metadata (removes EXIF data)
 * 7. Convert format (changes file type and applies quality)
 *
 * @param input - Image buffer or file path
 * @param filename - Original filename (used for generating output name)
 * @param operations - Object containing only the operations to apply
 */
export async function processImage(
  input: Buffer | string,
  filename: string,
  operations: ProcessingOperations
): Promise<ProcessingResult> {
  // Get original image info before processing
  const originalInfo = await getImageInfo(input, filename);

  // Create Sharp instance - this is our processing pipeline
  // All operations will be chained on this single instance
  let pipeline: Sharp = sharp(input);

  // ========================================
  // Apply operations in order (if specified)
  // ========================================

  // 1. RESIZE - Change image dimensions
  if (operations.resize) {
    pipeline = applyResize(pipeline, operations.resize);
  }

  // 2. CROP - Cut out a rectangular region
  if (operations.crop) {
    pipeline = applyCrop(pipeline, operations.crop);
  }

  // 3. ROTATE - Rotate by angle
  if (operations.rotate) {
    pipeline = applyRotate(pipeline, operations.rotate);
  }

  // 4. FLIP - Mirror horizontally or vertically
  if (operations.flip) {
    pipeline = applyFlip(pipeline, operations.flip);
  }

  // 5. EXTRACT - Extract a region (alternative to crop)
  if (operations.extract) {
    pipeline = applyExtract(pipeline, operations.extract);
  }

  // 6. STRIP METADATA - Remove EXIF data
  // This removes camera info, GPS coordinates, etc.
  // Good for privacy and reduces file size slightly
  if (operations.stripMetadata) {
    pipeline = pipeline.withMetadata({}); // Empty object = strip all metadata
  }

  // 7. CONVERT FORMAT - Change file type and quality
  // This should be last as it determines output format
  let outputFormat = originalInfo.format;
  if (operations.convert) {
    pipeline = applyFormat(pipeline, operations.convert);
    outputFormat = operations.convert.format;
  }

  // ========================================
  // Generate output and save
  // ========================================

  // Process the pipeline and get the buffer
  const outputBuffer = await pipeline.toBuffer();

  // Generate output filename
  const outputFilename = generateOutputFilename(filename, outputFormat);
  const outputPath = path.join(OUTPUT_DIR, outputFilename);

  // Ensure output directory exists
  if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  }

  // Save to file
  fs.writeFileSync(outputPath, outputBuffer);

  // Get result info
  const resultInfo = await getImageInfo(outputBuffer, outputFilename);

  return {
    success: true,
    original: originalInfo,
    result: resultInfo,
    outputPath: `/output/${outputFilename}`,
  };
}

/**
 * Apply resize operation to pipeline
 *
 * Sharp resize options:
 * - width/height: Target dimensions (can omit one to maintain aspect ratio)
 * - fit: How to fit image into dimensions
 *   - 'cover': Crop to fill (default)
 *   - 'contain': Fit inside, may letterbox
 *   - 'fill': Stretch to fill
 *   - 'inside': Resize to fit inside
 *   - 'outside': Resize to cover
 */
function applyResize(pipeline: Sharp, options: ResizeOptions): Sharp {
  return pipeline.resize({
    width: options.width,
    height: options.height,
    fit: options.fit || 'cover',
    withoutEnlargement: true, // Don't upscale if image is smaller
  });
}

/**
 * Apply crop operation using extract
 * Crop is implemented using Sharp's extract() method
 */
function applyCrop(pipeline: Sharp, options: CropOptions): Sharp {
  return pipeline.extract({
    left: options.x,
    top: options.y,
    width: options.width,
    height: options.height,
  });
}

/**
 * Apply rotate operation
 *
 * Sharp rotate:
 * - Angle in degrees (clockwise)
 * - Background color fills any new areas (default: black)
 */
function applyRotate(pipeline: Sharp, options: RotateOptions): Sharp {
  return pipeline.rotate(options.angle, {
    background: { r: 0, g: 0, b: 0, alpha: 0 }, // Transparent background
  });
}

/**
 * Apply flip operation
 *
 * Sharp has two methods:
 * - flip(): Flip vertically (top to bottom)
 * - flop(): Flip horizontally (left to right)
 */
function applyFlip(pipeline: Sharp, options: FlipOptions): Sharp {
  if (options.direction === 'horizontal') {
    return pipeline.flop(); // flop = horizontal flip
  } else {
    return pipeline.flip(); // flip = vertical flip
  }
}

/**
 * Apply extract operation
 * Extracts a rectangular region from the image
 */
function applyExtract(pipeline: Sharp, options: ExtractOptions): Sharp {
  return pipeline.extract({
    left: options.left,
    top: options.top,
    width: options.width,
    height: options.height,
  });
}

/**
 * Apply format conversion
 *
 * Each format has different options:
 * - JPEG: quality (1-100), progressive, mozjpeg optimization
 * - PNG: compressionLevel, progressive, palette
 * - WebP: quality (1-100), lossless, effort
 * - AVIF: quality (1-100), effort, lossless
 *
 * WebP and AVIF generally produce smaller files than JPEG at similar quality.
 */
function applyFormat(pipeline: Sharp, options: ConvertOptions): Sharp {
  const quality = options.quality || 80; // Default quality

  switch (options.format) {
    case 'jpeg':
      return pipeline.jpeg({
        quality,
        progressive: true, // Progressive loading for large images
        mozjpeg: true, // Use mozjpeg for better compression
      });

    case 'png':
      return pipeline.png({
        compressionLevel: 9, // Max compression
        progressive: true,
      });

    case 'webp':
      return pipeline.webp({
        quality,
        effort: 6, // Compression effort (0-6, higher = smaller file, slower)
      });

    case 'avif':
      return pipeline.avif({
        quality,
        effort: 6, // Compression effort (0-9)
      });

    default:
      return pipeline;
  }
}

/**
 * Generate output filename based on original name and new format
 */
function generateOutputFilename(originalName: string, format: string): string {
  const baseName = path.basename(originalName, path.extname(originalName));
  const timestamp = Date.now();
  return `${baseName}-${timestamp}.${format}`;
}
