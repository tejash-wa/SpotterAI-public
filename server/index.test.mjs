import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';

async function listen(server) {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return server.address().port;
}

async function app(env) {
  const reservation = http.createServer();
  const port = await listen(reservation);
  await new Promise((resolve) => reservation.close(resolve));
  const child = spawn(process.execPath, ['server/index.mjs'], {
    env: { ...process.env, PORT: String(port), SARVAM_API_KEY: '', SPOTTER_COACH_ACCESS_TOKEN: '', SPOTTER_COACH_API_BASE_URL: '', ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let diagnostics = '';
  child.stdout.on('data', (chunk) => { diagnostics += chunk.toString(); });
  child.stderr.on('data', (chunk) => { diagnostics += chunk.toString(); });
  const base = `http://127.0.0.1:${port}`;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try { if ((await fetch(`${base}/api/health`)).ok) return { child, base }; }
    catch { await delay(50); }
  }
  child.kill();
  throw new Error(`Server did not start: ${diagnostics}`);
}

test('no-key backend starts and reports unavailable providers', async () => {
  const { child, base } = await app();
  try {
    const config = await (await fetch(`${base}/api/config`)).json();
    assert.deepEqual(config, { coachReady: false, sttReady: false, ttsReady: false });
    for (const route of ['coach', 'stt']) {
      const response = await fetch(`${base}/api/${route}`, { method: 'POST', body: '{}' });
      assert.equal(response.status, 503);
      assert.equal((await response.json()).error, 'Key not set');
    }
    // Without Sarvam, speech falls through to Google TTS; with no Google credentials it is unavailable.
    const speech = await fetch(`${base}/api/tts`, { method: 'POST', body: JSON.stringify({ text: 'Go lighter on the first set: 25 kilos.' }) });
    assert.equal(speech.status, 503);
    assert.equal((await speech.json()).error, 'Speech playback unavailable');
  } finally { child.kill(); }
});

test('serves Digital Asset Links for the ai.spotter.web TWA', async () => {
  const fingerprint = 'AA:BB:CC';
  const { child, base } = await app({ ANDROID_CERT_SHA256: ` ${fingerprint.toLowerCase()} ` });
  try {
    const response = await fetch(`${base}/.well-known/assetlinks.json`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /^application\/json/);
    assert.deepEqual(await response.json(), [{
      relation: ['delegate_permission/common.handle_all_urls'],
      target: { namespace: 'android_app', package_name: 'ai.spotter.web', sha256_cert_fingerprints: [fingerprint] },
    }]);
  } finally { child.kill(); }
});

test('backend forwards bounded coach, codemix STT, and MP3 TTS requests', async () => {
  const observed = [];
  const upstream = http.createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    observed.push({ path: request.url, headers: request.headers, body: body.toString('utf8') });
    if (request.url === '/speech-to-text') {
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ transcript: 'start set', language_code: 'en-IN' }));
    } else if (request.url === '/text-to-speech/stream') {
      response.writeHead(200, { 'Content-Type': 'audio/mpeg' });
      response.end(Buffer.from([73, 68, 51, 0, 0, 1]));
    } else {
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ decision: { decision: 'cue', spokenCue: 'Lead with your elbows.' }, modelId: 'mock', serverRequestMs: 1 }));
    }
  });
  const upstreamPort = await listen(upstream);
  const { child, base } = await app({
    SARVAM_API_KEY: 'mock-key', SARVAM_API_BASE_URL: `http://127.0.0.1:${upstreamPort}`,
    SPOTTER_COACH_API_BASE_URL: `http://127.0.0.1:${upstreamPort}`,
    SPOTTER_COACH_ACCESS_TOKEN: 'mock-token',
  });
  try {
    const config = await (await fetch(`${base}/api/config`)).json();
    assert.deepEqual(config, { coachReady: true, sttReady: true, ttsReady: true });
    const coach = await fetch(`${base}/api/coach`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ route: 'grounded-coach', request: { hello: 'world' } }) });
    assert.equal(coach.status, 200);
    assert.equal((await coach.json()).modelId, 'mock');
    const blocked = await fetch(`${base}/api/coach`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ route: 'https://example.com', request: {} }) });
    assert.equal(blocked.status, 400);
    const stt = await fetch(`${base}/api/stt`, { method: 'POST', headers: { 'Content-Type': 'audio/webm;codecs=opus' }, body: Buffer.alloc(128, 42) });
    assert.equal(stt.status, 200);
    assert.equal((await stt.json()).transcript, 'start set');
    const tts = await fetch(`${base}/api/tts`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: 'Start your set.', languageCode: 'en-IN' }) });
    assert.equal(tts.status, 200);
    assert.equal(tts.headers.get('content-type'), 'audio/mpeg');
    assert.equal((await tts.arrayBuffer()).byteLength, 6);
    assert.equal(observed[0].path, '/grounded-coach');
    assert.equal(observed[0].headers.authorization, 'Bearer mock-token');
    assert.equal(observed[1].path, '/speech-to-text');
    assert.equal(observed[1].headers['api-subscription-key'], 'mock-key');
    assert.match(observed[1].body, /saaras:v4/);
    assert.match(observed[1].body, /codemix/);
    assert.match(observed[1].body, /keyterms/);
    assert.equal(observed[2].path, '/text-to-speech/stream');
    assert.equal(observed[2].headers['api-subscription-key'], 'mock-key');
    assert.equal(JSON.parse(observed[2].body).model, 'bulbul:v4-flash');
  } finally { child.kill(); await new Promise((resolve) => upstream.close(resolve)); }
});
