/**
 * TypeScript interfaces for the Image Processor API
 *
 * These types define the shape of data throughout the application.
 * Using interfaces makes the code self-documenting and catches errors at compile time.
 */

/**
 * Resize operation options
 * - width: Target width in pixels
 * - height: Target height in pixels (optional - maintains aspect ratio if omitted)
 * - fit: How to fit the image into the dimensions
 *   - 'cover': Crop to fill dimensions (may cut parts of image)
 *   - 'contain': Fit within dimensions (may add letterboxing)
 *   - 'fill': Stretch to fill (may distort image)
 *   - 'inside': Resize to fit inside dimensions
 *   - 'outside': Resize to cover dimensions
 */
export interface ResizeOptions {
  width?: number;
  height?: number;
  fit?: 'cover' | 'contain' | 'fill' | 'inside' | 'outside';
}

/**
 * Crop operation options
 * Specifies a rectangular region to keep
 * Coordinates start from top-left corner (0, 0)
 */
export interface CropOptions {
  x: number;      // Left position
  y: number;      // Top position
  width: number;  // Width of crop region
  height: number; // Height of crop region
}

export interface ExtractOptions {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Rotate operation options
 * - angle: Rotation in degrees (clockwise)
 *   Common values: 90, 180, 270
 *   Can be any number for custom rotation
 */
export interface RotateOptions {
  angle: number;
}

/**
 * Flip operation options
 * - direction: 'horizontal' flips left-right, 'vertical' flips top-bottom
 */
export interface FlipOptions {
  direction: 'horizontal' | 'vertical';
}


/**
 * Convert operation options
 * - format: Target image format
 * - quality: Compression quality (1-100)
 *   Higher = better quality, larger file
 *   Recommended: 75-85 for web
 */
export const conversionFormats = ['jpeg', 'png', 'webp', 'avif'] as const;
export type ConversionFormat = typeof conversionFormats[number];
export type OutputFormat = ConversionFormat | 'gif' | 'tiff';

export interface ConvertOptions {
  format: ConversionFormat;
  quality?: number; // 1-100, default varies by format
}

/**
 * All available operations
 * Each property is optional - only include operations you want to apply
 * Operations are applied in order: auto-orient -> resize -> crop -> rotate -> flip -> extract -> convert
 */
export interface ProcessingOperations {
  resize?: ResizeOptions;
  crop?: CropOptions;
  rotate?: RotateOptions;
  flip?: FlipOptions;
  extract?: ExtractOptions;
  convert?: ConvertOptions;
  stripMetadata?: boolean;
}

/**
 * Image metadata returned from getImageInfo()
 */
export interface ImageInfo {
  name: string;
  size: number;       // File size in bytes
  width: number;
  height: number;
  format: OutputFormat;
}

/**
 * Result of processing an image
 */
export interface ProcessingResult {
  success: boolean;
  original: ImageInfo;
  result: ImageInfo;
  outputPath: string;
}

/**
 * API error response
 */
export interface ErrorResponse {
  success: false;
  error: string;
}
