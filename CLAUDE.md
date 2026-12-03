# CLAUDE.md

Project context for Claude Code.

## Project Overview

Image Processor is a web-based image processing API with a frontend UI. Users upload images, select operations, and download processed results.

## Tech Stack

- **Backend**: Express.js + TypeScript
- **Image Processing**: Sharp.js (libvips under the hood)
- **File Upload**: Multer with memory storage
- **Frontend**: Vanilla HTML/CSS/JS (no framework)

## Commands

```bash
npm run dev      # Start dev server with nodemon (hot reload)
npm run build    # Compile TypeScript to dist/
npm start        # Run production build
```

Server runs on `http://localhost:3001`

## Project Structure

```
src/
├── index.ts              # Express app entry point
├── routes/images.ts      # API endpoints
├── services/imageService.ts  # Sharp processing logic
├── middleware/upload.ts  # Multer config
└── types/index.ts        # TypeScript interfaces

public/                   # Static frontend (served at root)
├── index.html
├── style.css
└── app.js

output/                   # Processed images (gitignored)
uploads/                  # Temp uploads (gitignored)
```

## API Endpoints

- `POST /api/process` - Process image with operations
- `POST /api/info` - Get image metadata
- `GET /api/outputs` - List processed images
- `DELETE /api/outputs/:filename` - Delete processed image
- `GET /health` - Health check

## Key Patterns

### Sharp Pipeline
All image operations are chained on a single Sharp instance for performance (one decode/encode cycle):
```typescript
sharp(input).resize().rotate().webp().toBuffer()
```

### Operations Object
Processing operations are passed as JSON with only the desired operations included:
```json
{
  "resize": { "width": 800 },
  "convert": { "format": "webp", "quality": 80 }
}
```

## Code Style

- TypeScript strict mode enabled
- Extensive code comments (learning-focused codebase)
- Express async handlers with try/catch and next(error)
- Multer memory storage (no temp files)

## Limits

- Max file size: 50MB
- Accepted formats: JPEG, PNG, WebP, AVIF, GIF, TIFF
- Output formats: JPEG, PNG, WebP, AVIF
