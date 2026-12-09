const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const sharp = require('sharp');
const { createApp } = require('../dist/index.js');

async function serve(t, options) {
  const tmp = path.resolve(os.tmpdir());
  const directory = await fs.mkdtemp(path.join(tmp, 'sharp-app-test-'));
  assert.equal(path.dirname(directory), tmp);
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const app = createApp({ directory, ...options });
  const server = await new Promise((resolve, reject) => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
    listening.on('error', reject);
  });
  t.after(() => new Promise(resolve => {
    server.close(resolve);
    server.closeAllConnections();
  }));
  const url = 'http://127.0.0.1:' + server.address().port;

  function request(route, options) {
    return fetch(url + route, options);
  }

  async function upload(image, operations, options = {}) {
    const { name = 'fixture.png', mime = 'image/png', headers, route = '/api/process' } = options;
    const form = new FormData();
    form.append('image', new Blob([image], { type: mime }), name);
    if (operations !== undefined) form.append('operations', JSON.stringify(operations));
    const response = await request(route, { method: 'POST', body: form, headers });
    return { status: response.status, body: await response.json() };
  }

  return { directory, request, upload };
}

function fixture() {
  return sharp({
    create: { width: 8, height: 6, channels: 3, background: '#4080ff' },
  }).png().toBuffer();
}

async function imageBody(response, contentType) {
  assert.equal(response.status, 200);
  if (contentType) assert.equal(response.headers.get('content-type'), contentType);
  return Buffer.from(await response.arrayBuffer());
}

test('preview reports the actual resize frame for every Sharp fit without saving a file', async t => {
  const { request, upload } = await serve(t);
  const image = await fixture();
  for (const fit of ['cover', 'contain', 'fill', 'inside', 'outside']) {
    const resize = { width: 4, height: 5, fit };
    const result = await upload(image, { resize }, { route: '/api/preview' });
    assert.equal(result.status, 200);
    const preview = result.body.preview;
    const { info } = await sharp(image)
      .resize({ ...resize, withoutEnlargement: true }).png().toBuffer({ resolveWithObject: true });
    assert.deepEqual([preview.resized.width, preview.resized.height], [info.width, info.height], fit);
    if (fit === 'cover') {
      assert.deepEqual(preview.frame, { width: 7, height: 5 });
      assert.deepEqual(preview.resized, { x: 2, y: 0, width: 4, height: 5 });
    } else {
      assert.deepEqual(preview.resized, { x: 0, y: 0, ...preview.frame });
    }
    const thumbnail = Buffer.from(preview.thumbnail.dataUrl.split(',')[1], 'base64');
    const metadata = await sharp(thumbnail).metadata();
    assert.equal(metadata.format, 'webp');
    assert.deepEqual([metadata.width, metadata.height], [preview.frame.width, preview.frame.height]);
  }

  const unscaled = await upload(image, { resize: { width: 12, height: 4, fit: 'cover' } }, { route: '/api/preview' });
  assert.deepEqual(unscaled.body.preview.resized, { x: 0, y: 1, width: 8, height: 4 });
  const original = await upload(image, undefined, { route: '/api/preview' });
  assert.deepEqual(original.body.preview.resized, { x: 0, y: 0, width: 8, height: 6 });
  assert.deepEqual((await (await request('/api/outputs')).json()).files, []);
});

test('validates conversion and crop and explains out-of-bounds requests', async t => {
  const { request, upload } = await serve(t);
  const input = await fixture();
  const unsupported = await upload(input, { convert: { format: 'bmp' } });
  assert.equal(unsupported.status, 400);
  assert.match(unsupported.body.error, /convert\.format/);

  const invalidDimensions = await upload(input, { crop: { x: 0, y: 0, width: 2, height: -1 } });
  assert.equal(invalidDimensions.status, 400);
  assert.match(invalidDimensions.body.error, /crop\.height/);

  const outside = await upload(input, {
    resize: { width: 4, height: 3 },
    crop: { x: 3, y: 0, width: 2, height: 2 },
  });
  assert.equal(outside.status, 400);
  assert.match(outside.body.error, /Crop rectangle must fit/);
  assert.deepEqual((await (await request('/api/outputs')).json()).files, []);
});

test('accepts each supported image decoder and rejects unsupported image contents', async t => {
  const { upload } = await serve(t);
  const input = await fixture();
  for (const format of ['jpeg', 'png', 'webp', 'avif', 'gif', 'tiff']) {
    const encoded = await sharp(input).toFormat(format).toBuffer();
    const processed = await upload(encoded, {}, { name: 'fixture.' + format, mime: 'image/' + format });
    assert.equal(processed.status, 200, format);
    assert.equal(processed.body.result.format, format);
  }
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>');
  const rejected = await upload(svg, {});
  assert.equal(rejected.status, 400);
});

test('applies EXIF orientation and strips metadata only when requested', async t => {
  const { request, upload } = await serve(t);
  const artist = 'Synthetic test artist';
  const jpeg = await sharp(await fixture())
    .withExif({ IFD0: { Artist: artist } })
    .withMetadata({ orientation: 6 })
    .jpeg()
    .toBuffer();
  assert.equal((await sharp(jpeg).metadata()).orientation, 6);
  const options = { name: 'oriented.jpg', mime: 'image/jpeg' };
  const priorInfo = await upload(jpeg, undefined, { ...options, route: '/api/info' });
  assert.deepEqual([priorInfo.body.info.width, priorInfo.body.info.height], [6, 8]);

  for (const flag of [undefined, false, true]) {
    const { status, body } = await upload(jpeg, { stripMetadata: flag }, options);
    assert.equal(status, 200);
    const output = await sharp(await imageBody(await request(body.outputPath))).metadata();
    assert.deepEqual([output.width, output.height], [6, 8]);
    assert.ok(!output.orientation || output.orientation === 1);
    assert.equal(output.exif?.includes(Buffer.from(artist)) ?? false, flag !== true);
    if (flag === true) assert.equal(output.exif, undefined);
  }

  const combined = await upload(jpeg, {
    rotate: { angle: 90 }, flip: { direction: 'horizontal' }, stripMetadata: false,
  }, options);
  assert.equal(combined.status, 200);
  const metadata = await sharp(await imageBody(await request(combined.body.outputPath))).metadata();
  assert.ok(metadata.exif?.includes(Buffer.from(artist)));
});

test('runs resize, crop, rotate, flip, and extract in order', async t => {
  const { request, upload } = await serve(t);
  const pixels = Buffer.from(Array.from({ length: 8 * 6 * 3 }, (_, i) => (i * 17) % 256));
  const input = await sharp(pixels, { raw: { width: 8, height: 6, channels: 3 } }).png().toBuffer();
  const operations = {
    resize: { width: 6, height: 4, fit: 'fill' },
    crop: { x: 1, y: 0, width: 4, height: 3 },
    rotate: { angle: 90 },
    flip: { direction: 'horizontal' },
    extract: { left: 0, top: 1, width: 2, height: 3 },
  };
  const processed = await upload(input, operations);
  assert.equal(processed.status, 200);

  const resized = await sharp(input).resize(operations.resize).png().toBuffer();
  const cropped = await sharp(resized).extract({ left: 1, top: 0, width: 4, height: 3 }).png().toBuffer();
  const rotated = await sharp(cropped).rotate(90).png().toBuffer();
  const flipped = await sharp(rotated).flop().png().toBuffer();
  const expected = await sharp(flipped).extract(operations.extract).raw().toBuffer();
  const actual = await sharp(await imageBody(await request(processed.body.outputPath))).raw().toBuffer();
  assert.deepEqual(actual, expected);

  const legacy = await upload(input, { extract: { left: 1, top: 2, width: 3, height: 2 } });
  assert.equal(legacy.status, 200);
  assert.deepEqual([legacy.body.result.width, legacy.body.result.height], [3, 2]);
});

test('returns AVIF filenames, metadata, and content type', async t => {
  const { request, upload } = await serve(t);
  const input = await sharp(await fixture()).avif().toBuffer();
  const { body, status } = await upload(input, { rotate: { angle: 90 } }, {
    name: 'fixture.avif', mime: 'image/avif',
  });
  assert.equal(status, 200);
  assert.equal(body.original.format, 'avif');
  assert.equal(body.result.format, 'avif');
  assert.match(body.result.name, /\.avif$/);
  const output = await sharp(await imageBody(await request(body.outputPath), 'image/avif')).metadata();
  assert.equal(output.compression, 'av1');
  assert.deepEqual([output.width, output.height], [6, 8]);
});

test('gives concurrent results separate URLs and serves existing encoded names', async t => {
  const { directory, request, upload } = await serve(t);
  const input = await fixture();
  const [first, second] = await Promise.all([3, 6].map(width => upload(
    input, { resize: { width } }, { name: 'trip #2.png' }
  )));
  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  assert.notEqual(first.body.outputPath, second.body.outputPath);
  assert.equal((await sharp(await imageBody(await request(first.body.outputPath))).metadata()).width, 3);
  assert.equal((await sharp(await imageBody(await request(second.body.outputPath))).metadata()).width, 6);

  const legacyName = 'old trip #2 %.png';
  await fs.writeFile(path.join(directory, 'output', legacyName), input);
  const outputs = (await (await request('/api/outputs')).json()).files;
  const legacyOutput = outputs.find(file => file.name === legacyName);
  assert.match(legacyOutput.path, /%23/);
  assert.deepEqual(await imageBody(await request(legacyOutput.path)), input);
  assert.equal((await request('/api/outputs/' + encodeURIComponent(legacyName), { method: 'DELETE' })).status, 200);
  assert.equal((await request(legacyOutput.path)).status, 404);
});

test('requires authentication for a shared server and isolates each owner', async t => {
  assert.throws(() => createApp({ host: '0.0.0.0' }), /IMAGE_USERS/);
  const users = { alice: randomUUID(), bob: randomUUID() };
  const { request, upload } = await serve(t, { host: '0.0.0.0', users: JSON.stringify(users) });
  const auth = name => ({ Authorization: 'Basic ' + Buffer.from(name + ':' + users[name]).toString('base64') });
  const anonymous = await request('/api/outputs');
  assert.equal(anonymous.status, 401);
  assert.match(anonymous.headers.get('www-authenticate'), /^Basic/);
  assert.equal((await request('/health')).status, 200);

  const saved = await upload(await fixture(), {}, { headers: auth('alice') });
  assert.equal(saved.status, 200);
  assert.deepEqual((await (await request('/api/outputs', { headers: auth('bob') })).json()).files, []);
  assert.equal((await request(saved.body.outputPath)).status, 401);
  assert.equal((await request(saved.body.outputPath, { headers: auth('bob') })).status, 404);
  const remove = '/api/outputs/' + encodeURIComponent(saved.body.result.name);
  assert.equal((await request(remove, { method: 'DELETE', headers: auth('bob') })).status, 404);
  await imageBody(await request(saved.body.outputPath, { headers: auth('alice') }));
  assert.equal((await request(remove, { method: 'DELETE', headers: auth('alice') })).status, 200);
});

test('blocks a cross-origin write to the local workspace', async t => {
  const { request, upload } = await serve(t);
  const input = await fixture();
  const blocked = await upload(input, {}, { headers: { Origin: 'https://other.example' } });
  assert.equal(blocked.status, 403);
  assert.equal((await request('/api/outputs')).status, 200);
  assert.deepEqual((await (await request('/api/outputs')).json()).files, []);
});
