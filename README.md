# Image Processor

A high-performance image processing API and web interface built with Express, TypeScript, and Sharp.js.

## Features

- **Resize** - Change dimensions with multiple fit modes (cover, contain, fill, inside, outside)
- **Crop** - Cut out a rectangular region by coordinates
- **Rotate** - Rotate by 90°, 180°, 270°, or custom angles
- **Flip** - Mirror horizontally or vertically
- **Extract** - Extract a specific region from the image
- **Convert** - Change format to WebP, AVIF, JPEG, or PNG with quality control
- **Strip Metadata** - Remove EXIF data for privacy and smaller file sizes

## Tech Stack

- **Backend**: Express.js + TypeScript
- **Image Processing**: Sharp.js (libvips)
- **File Upload**: Multer (memory storage)
- **Frontend**: Vanilla HTML/CSS/JS with dark mode UI

## Getting Started

### Prerequisites

- Node.js 18+
- npm

### Installation

```bash
# Clone the repository
git clone <repo-url>
cd image-processor

# Install dependencies
npm install

# Start development server
npm run dev
```

The server will start at `http://localhost:3001`

### Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start development server with hot reload |
| `npm run build` | Compile TypeScript to JavaScript |
| `npm start` | Run production build |

## API Reference

### Process Image

```
POST /api/process
Content-Type: multipart/form-data
```

**Parameters:**
- `image` (file) - The image file to process
- `operations` (JSON string) - Processing operations to apply

**Example operations:**
```json
{
  "resize": { "width": 800, "height": 600, "fit": "cover" },
  "rotate": { "angle": 90 },
  "convert": { "format": "webp", "quality": 80 },
  "stripMetadata": true
}
```

**Response:**
```json
{
  "success": true,
  "original": {
    "name": "photo.jpg",
    "size": 2048000,
    "width": 4000,
    "height": 3000,
    "format": "jpeg"
  },
  "result": {
    "name": "photo-1706000000000.webp",
    "size": 150000,
    "width": 800,
    "height": 600,
    "format": "webp"
  },
  "outputPath": "/output/photo-1706000000000.webp"
}
```

### Get Image Info

```
POST /api/info
Content-Type: multipart/form-data
```

Returns metadata about an uploaded image without processing it.

### List Processed Images

```
GET /api/outputs
```

Returns a list of all processed images in the output folder.

### Delete Processed Image

```
DELETE /api/outputs/:filename
```

Deletes a processed image from the output folder.

### Health Check

```
GET /health
```

Returns server status.

## Project Structure

```
image-processor/
├── src/
│   ├── index.ts              # Express server entry point
│   ├── routes/
│   │   └── images.ts         # API route handlers
│   ├── services/
│   │   └── imageService.ts   # Sharp.js processing logic
│   ├── middleware/
│   │   └── upload.ts         # Multer file upload config
│   └── types/
│       └── index.ts          # TypeScript interfaces
├── public/
│   ├── index.html            # Web UI
│   ├── style.css             # Dark mode styles
│   └── app.js                # Frontend JavaScript
├── uploads/                  # Temporary upload storage
├── output/                   # Processed images
├── package.json
└── tsconfig.json
```

## How It Works

The image processing uses Sharp's **pipeline pattern** for optimal performance:

```typescript
sharp(input)
  .resize(800)      // chained
  .rotate(90)       // chained
  .webp()           // chained
  .toBuffer()       // single output
```

This approach ensures there's only ONE decode and ONE encode cycle, regardless of how many operations are applied.

## Supported Formats

**Input:** JPEG, PNG, WebP, AVIF, GIF, TIFF

**Output:** JPEG, PNG, WebP, AVIF

## Configuration

| Environment Variable | Default | Description |
|---------------------|---------|-------------|
| `PORT` | 3001 | Server port |

## Limits

- Max file size: 50MB
- Max files per request: 10

## License

ISC
