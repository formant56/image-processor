import { RequestHandler, Router } from 'express';
import fs from 'fs/promises';
import path from 'path';
import { HttpError } from '../httpError';
import { uploadSingle } from '../middleware/upload';
import { getImageInfo, getResizePreview, processImage } from '../services/imageService';
import { findOutput, isMissingFile, isOutputName, listOutputs } from '../services/outputStore';
import { parseOperations } from './operations';

const router = Router();

router.post('/process', uploadSingle, async (req, res) => {
  if (!req.file) throw new HttpError(400, 'No image file provided. Please upload an image.');
  const operations = parseOperations(req.body?.operations);
  const result = await processImage(
    req.file.buffer, req.file.originalname, operations, res.locals.outputDirectory
  );
  res.json(result);
});

router.post('/info', uploadSingle, async (req, res) => {
  if (!req.file) throw new HttpError(400, 'No image file provided.');
  const info = await getImageInfo(req.file.buffer, req.file.originalname);
  res.json({ success: true, info });
});

router.post('/preview', uploadSingle, async (req, res) => {
  if (!req.file) throw new HttpError(400, 'No image file provided.');
  const { resize } = parseOperations(req.body?.operations);
  const preview = await getResizePreview(req.file.buffer, req.file.originalname, resize);
  res.set('Cache-Control', 'private, no-store');
  res.json({ success: true, preview });
});

router.get('/outputs', async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const files = await listOutputs(res.locals.outputDirectory);
  res.json({ success: true, files });
});

function validateFilename(name: string | string[] | undefined): string {
  if (typeof name !== 'string' || !isOutputName(name)) {
    throw new HttpError(400, 'Invalid output filename.');
  }
  return name;
}

export const downloadOutput: RequestHandler = async (req, res, next) => {
  const name = validateFilename(req.params.filename);
  const directory: string = res.locals.outputDirectory;
  if (!await findOutput(directory, name)) throw new HttpError(404, 'File not found.');
  res.sendFile(name, {
    root: directory,
    headers: { 'Cache-Control': 'private, no-store', 'Cross-Origin-Resource-Policy': 'same-origin' },
  }, error => {
    if (error) next(isMissingFile(error) ? new HttpError(404, 'File not found.') : error);
  });
};

router.delete('/outputs/:filename', async (req, res) => {
  const name = validateFilename(req.params.filename);
  const directory: string = res.locals.outputDirectory;
  if (!await findOutput(directory, name)) throw new HttpError(404, 'File not found.');
  try {
    await fs.unlink(path.join(directory, name));
  } catch (error) {
    if (isMissingFile(error)) throw new HttpError(404, 'File not found.');
    throw error;
  }
  res.json({ success: true, message: 'Deleted ' + name });
});

export default router;
