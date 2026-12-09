import sharp, { Metadata, Sharp } from 'sharp';
import { HttpError } from '../httpError';
import { ImageInfo, OutputFormat, ProcessingOperations, ProcessingResult, ResizeOptions } from '../types';
import { outputUrl, saveOutput } from './outputStore';

// Restrict uploads to the decoders for the supported image formats.
sharp.block({ operation: ['VipsForeignLoad'] });
sharp.unblock({
  operation: [
    'VipsForeignLoadJpegBuffer', 'VipsForeignLoadPngBuffer', 'VipsForeignLoadWebpBuffer',
    'VipsForeignLoadHeifBuffer', 'VipsForeignLoadNsgifBuffer', 'VipsForeignLoadTiffBuffer',
  ],
});

function imageFormat(metadata: Metadata): OutputFormat {
  const format = metadata.format;
  switch (format) {
    case 'heif':
      if (metadata.compression === 'av1') return 'avif';
      break;
    case 'jpeg':
    case 'png':
    case 'webp':
    case 'gif':
    case 'tiff':
      return format;
  }
  throw new HttpError(415, 'Upload a JPEG, PNG, WebP, AVIF, GIF, or TIFF image.');
}

async function readImage(input: Buffer, name: string) {
  let metadata: Metadata;
  try {
    metadata = await sharp(input).metadata();
  } catch {
    throw new HttpError(400, 'Could not read the uploaded image.');
  }

  const info: ImageInfo = {
    name,
    size: input.length,
    width: metadata.autoOrient.width,
    height: metadata.autoOrient.height,
    format: imageFormat(metadata),
  };
  return { metadata, info };
}

export async function getImageInfo(input: Buffer, name: string): Promise<ImageInfo> {
  return (await readImage(input, name)).info;
}

function resizeImage(pipeline: Sharp, resize: ResizeOptions): Sharp {
  return pipeline.resize({ ...resize, withoutEnlargement: true });
}

export async function getResizePreview(input: Buffer, name: string, resize?: ResizeOptions) {
  const { info: original } = await readImage(input, name);
  let pipeline = sharp(input).autoOrient();
  let frame = { width: original.width, height: original.height };
  let resized = { x: 0, y: 0, ...frame };

  if (resize) {
    const { width, height, fit = 'cover' } = resize;
    // Outside uses the same scale as Cover. Keep the discarded area in the
    // thumbnail and reproduce Sharp's centered, round-up crop offset.
    const cover = fit === 'cover' && width !== undefined && height !== undefined;
    const { data, info } = await resizeImage(pipeline, { ...resize, fit: cover ? 'outside' : fit })
      .png({ compressionLevel: 1 }).toBuffer({ resolveWithObject: true });
    frame = { width: info.width, height: info.height };
    const keptWidth = cover ? Math.min(width, frame.width) : frame.width;
    const keptHeight = cover ? Math.min(height, frame.height) : frame.height;
    resized = {
      x: Math.ceil((frame.width - keptWidth) / 2),
      y: Math.ceil((frame.height - keptHeight) / 2),
      width: keptWidth,
      height: keptHeight,
    };
    pipeline = sharp(data);
  }

  const { data, info } = await resizeImage(pipeline, { width: 440, height: 240, fit: 'inside' })
    .webp({ quality: 85, effort: 2 }).toBuffer({ resolveWithObject: true });
  return {
    original: { width: original.width, height: original.height },
    frame,
    resized,
    thumbnail: { width: info.width, height: info.height, dataUrl: 'data:image/webp;base64,' + data.toString('base64') },
  };
}

type RegionOperation = 'Crop' | 'Extract';

async function render(pipeline: Sharp, region?: RegionOperation) {
  try {
    return await pipeline.toBuffer({ resolveWithObject: true });
  } catch (error) {
    if (region && error instanceof Error && error.message.includes('bad extract area')) {
      throw new HttpError(400, region + ' rectangle must fit within the image at that step.');
    }
    throw error;
  }
}

export async function processImage(
  input: Buffer,
  filename: string,
  operations: ProcessingOperations,
  outputDirectory: string
): Promise<ProcessingResult> {
  const { metadata, info: original } = await readImage(input, filename);
  const { resize, crop, rotate, flip, extract, convert, stripMetadata } = operations;
  const format = convert?.format ?? original.format;
  let pipeline = sharp(input).autoOrient();
  let region: RegionOperation | undefined;

  // Sharp can reorder geometry within a pipeline. Use a lossless image at
  // boundaries where its ordering differs from the API contract.
  async function finishStage() {
    if (!stripMetadata) pipeline.keepMetadata();
    if (metadata.depth === 'ushort') pipeline.toColourspace('rgb16');
    const { data } = await render(pipeline.png({ compressionLevel: 1 }), region);
    pipeline = sharp(data);
    region = undefined;
  }

  if (resize) resizeImage(pipeline, resize);
  if (crop) {
    pipeline.extract({ left: crop.x, top: crop.y, width: crop.width, height: crop.height });
    region = 'Crop';
  }
  if ((resize || crop) && (rotate || flip || (crop && extract))) await finishStage();
  if (rotate) pipeline.rotate(rotate.angle, { background: { r: 0, g: 0, b: 0, alpha: 0 } });
  if (rotate && flip) await finishStage();
  if (flip) {
    if (flip.direction === 'horizontal') pipeline.flop();
    else pipeline.flip();
  }
  if (extract) {
    if (rotate || flip) await finishStage();
    pipeline.extract(extract);
    region = 'Extract';
  }

  if (!stripMetadata) pipeline.keepMetadata();
  if (format === 'png' && metadata.depth === 'ushort') pipeline.toColourspace('rgb16');
  const quality = convert ? convert.quality ?? 80 : 100;
  const { data, info } = await render(encode(pipeline, format, quality), region);
  const name = await saveOutput(outputDirectory, format, data);

  return {
    success: true,
    original,
    result: { name, size: info.size, width: info.width, height: info.height, format },
    outputPath: outputUrl(name),
  };
}

function encode(pipeline: Sharp, format: OutputFormat, quality: number): Sharp {
  switch (format) {
    case 'jpeg':
      return pipeline.jpeg({ quality, progressive: true, mozjpeg: quality < 100 });
    case 'png':
      return pipeline.png({ compressionLevel: 9, progressive: true });
    case 'webp':
      return pipeline.webp({ quality, effort: 6 });
    case 'avif':
      return pipeline.avif({ quality, effort: 6 });
    case 'gif':
      return pipeline.gif();
    case 'tiff':
      return pipeline.tiff();
  }
}
