# Image Processor

A high-performance image processing API and web interface built with Express, TypeScript, and Sharp.js.

## Features

- **Resize** - Change dimensions with multiple fit modes (cover, contain, fill, inside, outside)
- **Crop** - Cut out a rectangular region by coordinates
- **Live preview** - See the areas removed by the resize fit and crop before processing
- **Rotate** - Rotate by 90°, 180°, 270°, or custom angles
- **Flip** - Mirror horizontally or vertically
- **Extract** - Extract a region after rotation and mirroring via the API
- **Convert** - Change format to WebP, AVIF, JPEG, or PNG with quality control
- **Strip Metadata** - Remove output metadata after applying the image's EXIF orientation

## Tech Stack

- **Backend**: Express.js + TypeScript
- **Image Processing**: Sharp.js (libvips)
- **File Upload**: Multer (memory storage)
- **Frontend**: Vanilla HTML/CSS/JS with dark mode UI

## Getting Started

### Prerequisites

- Node.js 18.17+ on 18.x, 20.3+ on 20.x, or 21+
- npm

### Installation

```bash
# Clone the repository
git clone https://github.com/Formant56/image-processor.git
cd image-processor

# Install dependencies
npm install

# Start development server
npm run dev
```

The server starts at `http://127.0.0.1:3001` for local, single-user access.

Select an image and enable Resize or Crop to see the preview change. The red overlays distinguish the areas removed by Cover and by your crop rectangle. Choose an aspect ratio in Resize and enter a height to calculate width. The Fit setting still controls how Sharp fits the image into those dimensions.

### Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start development server with hot reload |
| `npm run build` | Compile TypeScript to JavaScript |
| `npm start` | Run production build |
| `npm test` | Build and run the API and frontend regression tests |

## API Reference

### Process Image

```
POST /api/process
Content-Type: multipart/form-data
```

**Parameters:**
- `image` (file) - The image file to process
- `operations` (JSON string) - Processing operations to apply

The server applies EXIF orientation before resize, crop, rotate, flip, and extract, in that order. Crop coordinates refer to the resized image. The existing `extract` operation accepts `left`, `top`, `width`, and `height` in the image after rotation and mirroring. The server returns HTTP 400 with a message for invalid operations or rectangles that exceed their image bounds.

`stripMetadata: true` discards metadata. When omitted or set to `false`, the result retains metadata supported by the output format. When conversion is omitted, the server keeps the input's format.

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
    "name": "d85ee70b-c1b0-4991-ae64-acd7ae5e9f46.webp",
    "size": 150000,
    "width": 600,
    "height": 800,
    "format": "webp"
  },
  "outputPath": "/output/d85ee70b-c1b0-4991-ae64-acd7ae5e9f46.webp"
}
```

### Get Image Info

```
POST /api/info
Content-Type: multipart/form-data
```

Returns metadata about an uploaded image without processing it.

### Preview Resize

```
POST /api/preview
Content-Type: multipart/form-data
```

Accepts an image and an optional `operations.resize` object in the same form format as `/api/process`. Returns a thumbnail, the dimensions of its frame, and the rectangle kept by the resize fit. Crop coordinates are relative to that kept rectangle. Preview requests do not save an output file.

### List Processed Images

```
GET /api/outputs
```

Returns the current user's processed images with their download paths. In local single-user mode it includes existing image files in the root of `output/`.

### Download Processed Image

```
GET /output/:filename
```

Use the `outputPath` returned by processing or the `path` returned by listing. New filenames use unique IDs and the encoder's file extension. Clients should treat these names as opaque.

### Delete Processed Image

```
DELETE /api/outputs/:filename
```

Deletes a processed image owned by the current user. URL-encode the filename when building the request.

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
├── test/                     # Regression tests with generated images
├── output/                   # Processed images
├── package.json
└── tsconfig.json
```

## How It Works

Sharp chains compatible operations in a single pipeline. When a combination needs a different order from Sharp's native processing, the service passes a lossless intermediate image to the next stage.

## Supported Formats

**Input:** JPEG, PNG, WebP, AVIF, GIF, TIFF

**Conversion:** JPEG, PNG, WebP, AVIF. GIF and TIFF can also be saved in their input format.

## Configuration

| Environment Variable | Default | Description |
|---------------------|---------|-------------|
| `PORT` | 3001 | Server port |
| `HOST` | `127.0.0.1` | Bind address. A non-loopback address requires `IMAGE_USERS`. |
| `IMAGE_USERS` | Unset | JSON object mapping usernames to passwords. Enables HTTP Basic authentication and separate output storage for each username. |

For shared use, configure `IMAGE_USERS` with a separate strong password for each user. Serve the app behind an HTTPS reverse proxy that preserves the public Host header and forwards the Authorization header. Keep the upstream listener private. With authentication enabled, the UI and image APIs require sign-in, and existing single-user files stay in the local output directory. Health checks remain available without signing in.

## Limits

- One image per request, up to 50 MB
- Operations field up to 16 KB

## License

ISC
