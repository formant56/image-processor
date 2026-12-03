/**
 * Image Processor Frontend JavaScript
 *
 * Handles:
 * - File upload (drag & drop and click)
 * - Operation toggles and options
 * - Form submission to API
 * - Displaying results
 */

// ========================================
// DOM Elements
// ========================================

// Reference table toggle
const toggleReference = document.getElementById('toggleReference');
const referenceTable = document.getElementById('referenceTable');

toggleReference.addEventListener('click', () => {
  referenceTable.classList.toggle('hidden');
  toggleReference.textContent = referenceTable.classList.contains('hidden') ? 'Show' : 'Hide';
});

// Guide toggle
const toggleGuide = document.getElementById('toggleGuide');
const guideContent = document.getElementById('guideContent');

toggleGuide.addEventListener('click', () => {
  guideContent.classList.toggle('hidden');
  toggleGuide.textContent = guideContent.classList.contains('hidden') ? 'Show' : 'Hide';
});

const uploadZone = document.getElementById('uploadZone');
const fileInput = document.getElementById('fileInput');
const fileInfo = document.getElementById('fileInfo');
const fileName = document.getElementById('fileName');
const fileSize = document.getElementById('fileSize');
const fileDimensions = document.getElementById('fileDimensions');
const processBtn = document.getElementById('processBtn');
const resultsSection = document.getElementById('resultsSection');
const errorSection = document.getElementById('errorSection');
const errorMessage = document.getElementById('errorMessage');

// Operation checkboxes and option containers
const operations = {
  resize: {
    checkbox: document.getElementById('enableResize'),
    options: document.getElementById('resizeOptions'),
  },
  crop: {
    checkbox: document.getElementById('enableCrop'),
    options: document.getElementById('cropOptions'),
  },
  rotate: {
    checkbox: document.getElementById('enableRotate'),
    options: document.getElementById('rotateOptions'),
  },
  flip: {
    checkbox: document.getElementById('enableFlip'),
    options: document.getElementById('flipOptions'),
  },
  convert: {
    checkbox: document.getElementById('enableConvert'),
    options: document.getElementById('convertOptions'),
  },
  stripMetadata: {
    checkbox: document.getElementById('enableStripMetadata'),
    options: null, // No additional options
  },
};

// Current selected file
let selectedFile = null;

// Original image dimensions (for aspect ratio calculations)
let originalWidth = 0;
let originalHeight = 0;

// ========================================
// File Upload Handling
// ========================================

/**
 * Handle click on upload zone
 */
uploadZone.addEventListener('click', () => {
  fileInput.click();
});

/**
 * Handle file selection via input
 */
fileInput.addEventListener('change', (e) => {
  if (e.target.files && e.target.files[0]) {
    handleFile(e.target.files[0]);
  }
});

/**
 * Handle drag over
 */
uploadZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  uploadZone.classList.add('dragover');
});

/**
 * Handle drag leave
 */
uploadZone.addEventListener('dragleave', () => {
  uploadZone.classList.remove('dragover');
});

/**
 * Handle file drop
 */
uploadZone.addEventListener('drop', (e) => {
  e.preventDefault();
  uploadZone.classList.remove('dragover');

  if (e.dataTransfer.files && e.dataTransfer.files[0]) {
    handleFile(e.dataTransfer.files[0]);
  }
});

/**
 * Process the selected file
 */
async function handleFile(file) {
  // Check if it's an image
  if (!file.type.startsWith('image/')) {
    showError('Please select an image file.');
    return;
  }

  selectedFile = file;

  // Show file info
  fileName.textContent = file.name;
  fileSize.textContent = formatBytes(file.size);

  // Get image dimensions
  const img = new Image();
  img.onload = () => {
    originalWidth = img.width;
    originalHeight = img.height;
    fileDimensions.textContent = `${img.width} x ${img.height}`;
    URL.revokeObjectURL(img.src);
  };
  img.src = URL.createObjectURL(file);

  fileInfo.style.display = 'flex';
  processBtn.disabled = false;

  // Hide previous results/errors
  resultsSection.style.display = 'none';
  errorSection.style.display = 'none';
}

// ========================================
// Operation Toggles
// ========================================

/**
 * Toggle visibility of operation options when checkbox changes
 */
Object.values(operations).forEach((op) => {
  if (op.checkbox && op.options) {
    op.checkbox.addEventListener('change', () => {
      op.options.classList.toggle('visible', op.checkbox.checked);
    });
  }
});

/**
 * Auto-complete resize dimensions based on original aspect ratio
 */
const resizeWidth = document.getElementById('resizeWidth');
const resizeHeight = document.getElementById('resizeHeight');
let resizeDriver = null; // whichever field the user typed in first drives autocomplete

resizeWidth.addEventListener('input', () => {
  if (!resizeWidth.value && !resizeHeight.value) { resizeDriver = null; return; }
  if (!resizeDriver && resizeWidth.value) resizeDriver = 'width';
  if (resizeDriver === 'width' && originalWidth && originalHeight && resizeWidth.value) {
    const ratio = originalHeight / originalWidth;
    resizeHeight.value = Math.round(parseInt(resizeWidth.value) * ratio);
  }
});

resizeHeight.addEventListener('input', () => {
  if (!resizeWidth.value && !resizeHeight.value) { resizeDriver = null; return; }
  if (!resizeDriver && resizeHeight.value) resizeDriver = 'height';
  if (resizeDriver === 'height' && originalWidth && originalHeight && resizeHeight.value) {
    const ratio = originalWidth / originalHeight;
    resizeWidth.value = Math.round(parseInt(resizeHeight.value) * ratio);
  }
});

/**
 * Auto-complete crop dimensions based on original aspect ratio
 * Tracks which field the user is actively editing so the other updates continuously
 */
const cropWidth = document.getElementById('cropWidth');
const cropHeight = document.getElementById('cropHeight');
let cropDriver = null;

cropWidth.addEventListener('input', () => {
  if (!cropWidth.value && !cropHeight.value) { cropDriver = null; return; }
  if (!cropDriver && cropWidth.value) cropDriver = 'width';
  if (cropDriver === 'width' && originalWidth && originalHeight && cropWidth.value) {
    const ratio = originalHeight / originalWidth;
    cropHeight.value = Math.round(parseInt(cropWidth.value) * ratio);
  }
});

cropHeight.addEventListener('input', () => {
  if (!cropWidth.value && !cropHeight.value) { cropDriver = null; return; }
  if (!cropDriver && cropHeight.value) cropDriver = 'height';
  if (cropDriver === 'height' && originalWidth && originalHeight && cropHeight.value) {
    const ratio = originalWidth / originalHeight;
    cropWidth.value = Math.round(parseInt(cropHeight.value) * ratio);
  }
});

/**
 * Handle rotate angle selection
 */
const rotateAngle = document.getElementById('rotateAngle');
const customAngleGroup = document.getElementById('customAngleGroup');

rotateAngle.addEventListener('change', () => {
  customAngleGroup.style.display = rotateAngle.value === 'custom' ? 'block' : 'none';
});

/**
 * Update quality display value
 */
const convertQuality = document.getElementById('convertQuality');
const qualityValue = document.getElementById('qualityValue');

convertQuality.addEventListener('input', () => {
  qualityValue.textContent = convertQuality.value;
});

// ========================================
// Form Submission
// ========================================

/**
 * Handle process button click
 */
processBtn.addEventListener('click', async () => {
  if (!selectedFile) {
    showError('Please select an image first.');
    return;
  }

  // Build operations object
  const ops = buildOperationsObject();

  // Show loading state
  processBtn.disabled = true;
  processBtn.classList.add('loading');
  processBtn.textContent = 'Processing...';
  errorSection.style.display = 'none';
  resultsSection.style.display = 'none';

  try {
    // Create form data
    const formData = new FormData();
    formData.append('image', selectedFile);
    formData.append('operations', JSON.stringify(ops));

    // Send to API
    const response = await fetch('/api/process', {
      method: 'POST',
      body: formData,
    });

    const result = await response.json();

    if (result.success) {
      showResults(result);
    } else {
      showError(result.error || 'Processing failed.');
    }
  } catch (error) {
    showError('Network error. Please try again.');
    console.error('Error:', error);
  } finally {
    // Reset button state
    processBtn.disabled = false;
    processBtn.classList.remove('loading');
    processBtn.textContent = 'Process Image';
  }
});

/**
 * Build the operations object from form inputs
 * Only includes operations that are checked
 */
function buildOperationsObject() {
  const ops = {};

  // Resize
  if (operations.resize.checkbox.checked) {
    const width = parseInt(document.getElementById('resizeWidth').value);
    const height = parseInt(document.getElementById('resizeHeight').value);
    const fit = document.getElementById('resizeFit').value;

    if (width || height) {
      ops.resize = { fit };
      if (width) ops.resize.width = width;
      if (height) ops.resize.height = height;
    }
  }

  // Crop
  if (operations.crop.checkbox.checked) {
    const x = parseInt(document.getElementById('cropX').value) || 0;
    const y = parseInt(document.getElementById('cropY').value) || 0;
    const width = parseInt(document.getElementById('cropWidth').value);
    const height = parseInt(document.getElementById('cropHeight').value);

    if (width && height) {
      ops.crop = { x, y, width, height };
    }
  }

  // Rotate
  if (operations.rotate.checkbox.checked) {
    let angle = document.getElementById('rotateAngle').value;
    if (angle === 'custom') {
      angle = parseInt(document.getElementById('customAngle').value) || 0;
    } else {
      angle = parseInt(angle);
    }
    ops.rotate = { angle };
  }

  // Flip
  if (operations.flip.checkbox.checked) {
    const direction = document.querySelector('input[name="flipDirection"]:checked').value;
    ops.flip = { direction };
  }


  // Convert
  if (operations.convert.checkbox.checked) {
    const format = document.getElementById('convertFormat').value;
    const quality = parseInt(document.getElementById('convertQuality').value);
    ops.convert = { format, quality };
  }

  // Strip Metadata
  if (operations.stripMetadata.checkbox.checked) {
    ops.stripMetadata = true;
  }

  return ops;
}

// ========================================
// Results Display
// ========================================

/**
 * Show processing results
 */
function showResults(result) {
  document.getElementById('resultOriginal').textContent =
    `${result.original.name} (${formatBytes(result.original.size)}, ${result.original.width}x${result.original.height})`;

  document.getElementById('resultProcessed').textContent =
    `${result.result.name} (${formatBytes(result.result.size)}, ${result.result.width}x${result.result.height})`;

  // Calculate savings
  const savings = ((1 - result.result.size / result.original.size) * 100).toFixed(1);
  const savingsEl = document.getElementById('resultSavings');

  if (savings > 0) {
    savingsEl.textContent = `${savings}% smaller`;
    savingsEl.style.color = 'var(--success)';
  } else if (savings < 0) {
    savingsEl.textContent = `${Math.abs(savings)}% larger`;
    savingsEl.style.color = 'var(--error)';
  } else {
    savingsEl.textContent = 'Same size';
    savingsEl.style.color = 'var(--text-secondary)';
  }

  // Set download link
  const downloadBtn = document.getElementById('downloadBtn');
  downloadBtn.href = result.outputPath;
  downloadBtn.download = result.result.name;

  resultsSection.style.display = 'block';
}

/**
 * Show error message
 */
function showError(message) {
  errorMessage.textContent = message;
  errorSection.style.display = 'block';
  resultsSection.style.display = 'none';
}

// ========================================
// Utility Functions
// ========================================

/**
 * Format bytes to human readable string
 */
function formatBytes(bytes) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}
