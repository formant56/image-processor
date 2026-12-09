function createImagePreview(readResize, readCrop, updateDimensions) {
  const section = document.getElementById('imagePreview');
  const canvas = document.getElementById('previewCanvas');
  const image = document.getElementById('previewImage');
  const status = document.getElementById('previewStatus');
  const resizeMask = document.getElementById('previewResizeMask');
  const cropMask = document.getElementById('previewCropMask');
  const keepFrame = document.getElementById('previewKeepFrame');
  const resizeKey = document.getElementById('previewResizeKey');
  const cropKey = document.getElementById('previewCropKey');
  let file;
  let settings;
  let timer;
  let request;
  let preview;
  let failure;

  function clearRequest() {
    clearTimeout(timer);
    request?.abort();
    request = undefined;
  }

  function clear() {
    clearRequest();
    file = undefined;
    preview = undefined;
    failure = undefined;
    image.removeAttribute('href');
    section.hidden = true;
  }

  async function load(selectedFile, resize, controller) {
    try {
      const form = new FormData();
      form.append('image', selectedFile);
      form.append('operations', JSON.stringify({ resize }));
      const response = await fetch('/api/preview', { method: 'POST', body: form, signal: controller.signal });
      const result = await response.json();
      if (request !== controller) return;
      if (!response.ok || !result.success) throw new Error(result.error || 'Could not load the preview.');
      preview = result.preview;
      updateDimensions(preview.original.width, preview.original.height);
    } catch (error) {
      if (request !== controller) return;
      failure = error.message || 'Could not load the preview.';
    }
    if (request === controller) update(selectedFile);
  }

  function update(selectedFile) {
    if (!selectedFile) return;
    section.hidden = false;
    let resize;
    let resizeMessage;
    try {
      resize = readResize();
    } catch (error) {
      resizeMessage = error.message;
    }

    const key = JSON.stringify(resize ?? null);
    if (selectedFile !== file || settings !== key) {
      clearRequest();
      file = selectedFile;
      settings = key;
      preview = undefined;
      failure = undefined;
      const controller = new AbortController();
      request = controller;
      // Crop edits reuse the thumbnail and update the overlay immediately.
      timer = setTimeout(() => load(selectedFile, resize, controller), 240);
    }

    canvas.toggleAttribute('hidden', !preview);
    if (!preview) {
      resizeKey.hidden = true;
      cropKey.hidden = true;
      status.textContent = failure || 'Loading preview…';
      return;
    }
    draw(preview, resize, resizeMessage);
  }

  function draw({ frame, resized, thumbnail }, resize, resizeMessage) {
    const source = { x: 0, y: 0, ...frame };
    const didResizeCrop = resized.width !== frame.width || resized.height !== frame.height;
    let crop;
    let cropMessage;
    try {
      crop = readCrop();
      if (crop && (crop.x + crop.width > resized.width || crop.y + crop.height > resized.height)) {
        crop = undefined;
        cropMessage = 'Crop must fit within the ' + dimensions(resized) + ' image.';
      }
    } catch (error) {
      cropMessage = error.message;
    }

    const kept = crop
      ? { x: resized.x + crop.x, y: resized.y + crop.y, width: crop.width, height: crop.height }
      : resized;
    const didCrop = kept.width !== resized.width || kept.height !== resized.height;
    canvas.setAttribute('viewBox', '0 0 ' + frame.width + ' ' + frame.height);
    canvas.setAttribute('width', thumbnail.width);
    canvas.setAttribute('height', thumbnail.height);
    image.setAttribute('width', frame.width);
    image.setAttribute('height', frame.height);
    image.setAttribute('href', thumbnail.dataUrl);
    resizeMask.setAttribute('d', didResizeCrop ? rectanglePath(source) + rectanglePath(resized) : '');
    cropMask.setAttribute('d', didCrop ? rectanglePath(resized) + rectanglePath(kept) : '');
    for (const [attribute, value] of Object.entries(kept)) keepFrame.setAttribute(attribute, value);
    keepFrame.setAttribute('visibility', didResizeCrop || didCrop ? 'visible' : 'hidden');
    resizeKey.hidden = !didResizeCrop;
    cropKey.hidden = !didCrop;

    const sizes = (resize ? 'After resize ' : 'Image size ') + dimensions(resized) +
      (crop ? '. After crop ' + dimensions(kept) : '') + '.';
    const message = resizeMessage || cropMessage;
    status.textContent = message ? sizes + ' ' + message : sizes;
  }

  return { clear, update };
}

function rectanglePath({ x, y, width, height }) {
  return `M${x},${y}h${width}v${height}h${-width}Z`;
}

function dimensions({ width, height }) {
  return `${width} × ${height} px`;
}
