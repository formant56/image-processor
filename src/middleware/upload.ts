import multer from 'multer';
import { HttpError } from '../httpError';

const imageTypes = new Set([
  'image/jpeg', 'image/jpg', 'image/png', 'image/webp',
  'image/avif', 'image/gif', 'image/tiff',
]);

const limits = {
  fileSize: 50 * 1024 * 1024,
  files: 1,
  fields: 1,
  fieldSize: 16 * 1024,
  fieldNestingDepth: 0,
};

export const uploadSingle = multer({
  storage: multer.memoryStorage(),
  limits,
  fileFilter: (req, file, callback) => {
    if (imageTypes.has(file.mimetype)) callback(null, true);
    else callback(new HttpError(415, 'Upload a JPEG, PNG, WebP, AVIF, GIF, or TIFF image.'));
  },
}).single('image');
