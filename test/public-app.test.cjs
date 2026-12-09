const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

function loadApp() {
  const elements = new Map();
  const images = [];
  const revoked = [];
  function element(id) {
    if (!elements.has(id)) {
      elements.set(id, {
        value: id === 'resizeFit' ? 'cover' : '',
        style: {},
        listeners: {},
        classList: { remove() {} },
        addEventListener(event, listener) {
          const previous = this.listeners[event];
          this.listeners[event] = () => {
            previous?.();
            listener();
          };
        },
      });
    }
    return elements.get(id);
  }
  const context = vm.createContext({
    document: { getElementById: element },
    Image: class { constructor() { images.push(this); } },
    URL: { createObjectURL: file => file.name, revokeObjectURL: url => revoked.push(url) },
    createImagePreview: () => ({ clear() {}, update() {} }),
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../public/app.js'), 'utf8'), context);
  const select = vm.runInContext('handleFile', context);
  const selectImage = name => select({ name, type: 'image/png', size: 100 });
  function loaded(index, naturalWidth, naturalHeight) {
    Object.assign(images[index], { naturalWidth, naturalHeight });
    images[index].onload();
  }
  return { element, selectImage, loaded, images, revoked };
}

test('only the current selection supplies dimensions and suggested values', () => {
  const { element, selectImage, loaded, images, revoked } = loadApp();
  const width = element('resizeWidth');
  const height = element('resizeHeight');

  selectImage('first.png');
  selectImage('second.png');
  loaded(1, 400, 800);
  loaded(0, 800, 400);
  width.value = '200';
  width.listeners.input();
  assert.equal(element('fileName').textContent, 'second.png');
  assert.equal(element('fileDimensions').textContent, '400 x 800');
  assert.equal(height.value, 400);

  selectImage('third.png');
  assert.equal(element('fileDimensions').textContent, '');
  assert.equal(height.value, '');
  loaded(2, 800, 400);
  assert.equal(height.value, 100);
  selectImage('unsupported.png');
  images[3].onerror();
  assert.equal(element('fileDimensions').textContent, 'Dimensions unavailable');
  assert.deepEqual(revoked, ['second.png', 'first.png', 'third.png', 'unsupported.png']);
});

test('ratio presets derive height from width and automatic mode restores source proportions', () => {
  const { element, selectImage, loaded } = loadApp();
  const aspect = element('resizeAspect');
  const width = element('resizeWidth');
  const height = element('resizeHeight');

  aspect.value = '16:9';
  aspect.listeners.change();
  assert.equal(height.readOnly, true);
  assert.equal(height.value, '');
  width.value = '450';
  width.listeners.input();
  assert.equal(height.value, 253);

  aspect.value = '9:16';
  aspect.listeners.change();
  assert.equal(height.value, 800);
  selectImage('wide.png');
  loaded(0, 800, 400);
  assert.equal(height.value, 800);

  aspect.value = '';
  aspect.listeners.change();
  assert.equal(height.readOnly, false);
  assert.equal(height.value, 225);
});

test('Fit guidance describes the mode that is selected', () => {
  const { element } = loadApp();
  const fit = element('resizeFit');
  const hint = element('resizeFitHint');
  assert.match(hint.textContent, /crops excess around the center/);

  for (const [mode, description] of [
    ['contain', /adds padding/],
    ['fill', /width and height independently/],
    ['inside', /within the target without padding/],
    ['outside', /extend past the target/],
    ['cover', /crops excess around the center/],
  ]) {
    fit.value = mode;
    fit.listeners.change();
    assert.match(hint.textContent, description);
  }
});
