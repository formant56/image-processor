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
let selectionVersion = 0;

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
    e.target.value = '';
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
function handleFile(file) {
  const version = ++selectionVersion;
  selectedFile = null;
  originalWidth = 0;
  originalHeight = 0;
  imagePreview.clear();
  fileDimensions.textContent = '';
  resizeSuggestions.clear();
  cropSuggestions.clear();
  resultsSection.style.display = 'none';
  errorSection.style.display = 'none';
  fileInfo.style.display = 'none';
  processBtn.classList.remove('loading');
  processBtn.textContent = 'Process Image';
  processBtn.disabled = true;

  if (!file.type.startsWith('image/')) {
    showError('Please select an image file.');
    return;
  }

  selectedFile = file;

  fileName.textContent = file.name;
  fileSize.textContent = formatBytes(file.size);

  const img = new Image();
  const url = URL.createObjectURL(file);
  img.onload = () => {
    URL.revokeObjectURL(url);
    if (version !== selectionVersion) return;
    if (!originalWidth) updateImageDimensions(img.naturalWidth, img.naturalHeight);
  };
  img.onerror = () => {
    URL.revokeObjectURL(url);
    if (version === selectionVersion && !originalWidth) fileDimensions.textContent = 'Dimensions unavailable';
  };
  img.src = url;

  fileInfo.style.display = 'flex';
  processBtn.disabled = false;
  refreshImagePreview();
}

function updateImageDimensions(width, height) {
  if (width === originalWidth && height === originalHeight) return;
  originalWidth = width;
  originalHeight = height;
  fileDimensions.textContent = `${width} x ${height}`;
  resizeSuggestions.update();
  cropSuggestions.update();
  refreshImagePreview();
}

function refreshImagePreview() {
  imagePreview.update(selectedFile);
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

function dimensionSuggestions(widthId, heightId, active = () => true) {
  const width = document.getElementById(widthId);
  const height = document.getElementById(heightId);
  let driver = null;
  let suggestion = null;

  function update() {
    if (!active()) return;
    const value = Number(driver?.value);
    if (!originalWidth || !originalHeight || !Number.isSafeInteger(value) || value <= 0) return;
    const other = driver === width ? height : width;
    if (other.value && other !== suggestion) return;
    const ratio = driver === width ? originalHeight / originalWidth : originalWidth / originalHeight;
    other.value = Math.max(1, Math.round(value * ratio));
    suggestion = other;
  }

  function clear() {
    if (suggestion) suggestion.value = '';
    suggestion = null;
  }

  for (const field of [width, height]) {
    field.addEventListener('input', () => {
      if (!active()) return;
      if (field === suggestion) suggestion = null;
      if (!field.value && field === driver) clear();
      if (!driver?.value) driver = field.value ? field : null;
      if (field === driver) update();
    });
  }

  function suggestFrom(field) {
    driver = field;
    update();
  }

  return { update, clear, suggestFrom };
}

const resizeAspect = document.getElementById('resizeAspect');
const resizeFit = document.getElementById('resizeFit');
const resizeFitHint = document.getElementById('resizeFitHint');
const resizeWidth = document.getElementById('resizeWidth');
const resizeHeight = document.getElementById('resizeHeight');
const resizeSuggestions = dimensionSuggestions('resizeWidth', 'resizeHeight', () => !resizeAspect.value);
const cropSuggestions = dimensionSuggestions('cropWidth', 'cropHeight');
const imagePreview = createImagePreview(readResize, readCrop, updateImageDimensions);

const resizeFitDescriptions = {
  cover: 'Keeps proportions and crops excess around the center to fill the target.',
  contain: 'Keeps the entire image and adds padding to fill the target.',
  fill: 'Resizes width and height independently, which can stretch the image.',
  inside: 'Keeps proportions and fits within the target without padding.',
  outside: 'Keeps proportions and covers the target without cropping. One side may extend past the target.',
};

function updateResizeFitHint() {
  resizeFitHint.textContent = resizeFitDescriptions[resizeFit.value];
}

resizeFit.addEventListener('change', updateResizeFitHint);
updateResizeFitHint();

function updateRatioHeight() {
  if (!resizeAspect.value) return;
  const width = Number(resizeWidth.value);
  const [ratioWidth, ratioHeight] = resizeAspect.value.split(':').map(Number);
  resizeHeight.value = Number.isSafeInteger(width) && width > 0
    ? Math.max(1, Math.round(width * ratioHeight / ratioWidth))
    : '';
}

resizeWidth.addEventListener('input', updateRatioHeight);
resizeAspect.addEventListener('change', () => {
  const width = resizeWidth.value;
  resizeSuggestions.clear();
  resizeWidth.value = width;
  resizeHeight.readOnly = Boolean(resizeAspect.value);
  if (resizeAspect.value) {
    updateRatioHeight();
  } else {
    resizeHeight.value = '';
    resizeSuggestions.suggestFrom(resizeWidth);
  }
});

for (const { checkbox, options } of [operations.resize, operations.crop]) {
  checkbox.addEventListener('change', refreshImagePreview);
  options.addEventListener('input', refreshImagePreview);
  options.addEventListener('change', refreshImagePreview);
}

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

  let ops;
  try {
    ops = buildOperationsObject();
  } catch (error) {
    showError(error.message);
    return;
  }
  const version = selectionVersion;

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
    if (version !== selectionVersion) return;

    if (result.success) {
      showResults(result);
    } else {
      showError(result.error || 'Processing failed.');
    }
  } catch (error) {
    if (version !== selectionVersion) return;
    showError('Network error. Please try again.');
    console.error('Error:', error);
  } finally {
    if (version === selectionVersion) {
      processBtn.disabled = false;
      processBtn.classList.remove('loading');
      processBtn.textContent = 'Process Image';
    }
  }
});

function pixels(id, label, minimum, fallback) {
  const input = document.getElementById(id);
  if (input.validity.badInput) throw new Error(`${label} must be a whole number.`);
  if (!input.value) return fallback;
  const value = Number(input.value);
  if (!Number.isSafeInteger(value) || value < minimum) {
    throw new Error(`${label} must be a whole number of at least ${minimum} pixels.`);
  }
  return value;
}

function readResize() {
  if (!operations.resize.checkbox.checked) return;
  const width = pixels('resizeWidth', 'Resize width', 1);
  const height = pixels('resizeHeight', 'Resize height', 1);
  const fit = resizeFit.value;
  if (resizeAspect.value && width === undefined) throw new Error('Enter a width for the selected aspect ratio.');
  if (width === undefined && height === undefined) throw new Error('Enter a resize width or height.');
  return { width, height, fit };
}

function readCrop() {
  if (!operations.crop.checkbox.checked) return;
  const x = pixels('cropX', 'Crop X', 0, 0);
  const y = pixels('cropY', 'Crop Y', 0, 0);
  const width = pixels('cropWidth', 'Crop width', 1);
  const height = pixels('cropHeight', 'Crop height', 1);
  if (width === undefined || height === undefined) throw new Error('Enter a crop width and height.');
  return { x, y, width, height };
}

function buildOperationsObject() {
  const ops = { resize: readResize(), crop: readCrop() };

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
