import { HttpError } from '../httpError';
import { conversionFormats, ProcessingOperations } from '../types';

const fits = ['cover', 'contain', 'fill', 'inside', 'outside'] as const;
const directions = ['horizontal', 'vertical'] as const;
const operationNames = new Set([
  'resize', 'crop', 'rotate', 'flip', 'extract', 'convert', 'stripMetadata',
]);
const maximumCoordinate = 2 ** 31 - 1;

function object(value: unknown, name: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new HttpError(400, `${name} must be an object.`);
  }
  return value as Record<string, unknown>;
}

function integer(value: unknown, name: string, minimum: number, maximum = maximumCoordinate): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < minimum || value > maximum) {
    throw new HttpError(400, `${name} must be a whole number between ${minimum} and ${maximum}.`);
  }
  return value;
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], name: string): T {
  const match = allowed.find(option => option === value);
  if (match === undefined) {
    throw new HttpError(400, `${name} must be one of: ${allowed.join(', ')}.`);
  }
  return match;
}

function rectangle(value: unknown, name: string, xName: string, yName: string) {
  const fields = object(value, name);
  const left = integer(fields[xName], `${name}.${xName}`, 0);
  const top = integer(fields[yName], `${name}.${yName}`, 0);
  const width = integer(fields.width, `${name}.width`, 1);
  const height = integer(fields.height, `${name}.height`, 1);
  if (left + width > maximumCoordinate || top + height > maximumCoordinate) {
    throw new HttpError(400, `${name} exceeds the supported coordinate range.`);
  }
  return { left, top, width, height };
}

export function parseOperations(value: unknown): ProcessingOperations {
  let decoded = value;
  if (typeof value === 'string') {
    try {
      decoded = JSON.parse(value);
    } catch {
      throw new HttpError(400, 'Invalid operations JSON.');
    }
  }

  const fields = object(decoded === undefined ? {} : decoded, 'operations');
  for (const name of Object.keys(fields)) {
    if (!operationNames.has(name)) {
      throw new HttpError(400, `Unknown operation: ${name}.`);
    }
  }

  const operations: ProcessingOperations = {};
  if (fields.resize !== undefined) {
    const { width, height, fit } = object(fields.resize, 'resize');
    if (width === undefined && height === undefined) {
      throw new HttpError(400, 'Resize requires a width or height.');
    }
    operations.resize = {
      width: width === undefined ? undefined : integer(width, 'resize.width', 1),
      height: height === undefined ? undefined : integer(height, 'resize.height', 1),
      fit: fit === undefined ? undefined : oneOf(fit, fits, 'resize.fit'),
    };
  }
  if (fields.crop !== undefined) {
    const { left, top, width, height } = rectangle(fields.crop, 'crop', 'x', 'y');
    operations.crop = { x: left, y: top, width, height };
  }
  if (fields.rotate !== undefined) {
    const { angle } = object(fields.rotate, 'rotate');
    if (typeof angle !== 'number' || !Number.isFinite(angle)) {
      throw new HttpError(400, 'rotate.angle must be a finite number.');
    }
    operations.rotate = { angle: angle % 360 };
  }
  if (fields.flip !== undefined) {
    const { direction } = object(fields.flip, 'flip');
    operations.flip = { direction: oneOf(direction, directions, 'flip.direction') };
  }
  if (fields.extract !== undefined) {
    operations.extract = rectangle(fields.extract, 'extract', 'left', 'top');
  }
  if (fields.convert !== undefined) {
    const { format, quality } = object(fields.convert, 'convert');
    operations.convert = {
      format: oneOf(format, conversionFormats, 'convert.format'),
      quality: quality === undefined ? undefined : integer(quality, 'convert.quality', 1, 100),
    };
  }
  if (fields.stripMetadata !== undefined) {
    if (typeof fields.stripMetadata !== 'boolean') {
      throw new HttpError(400, 'stripMetadata must be a boolean.');
    }
    operations.stripMetadata = fields.stripMetadata;
  }
  return operations;
}
