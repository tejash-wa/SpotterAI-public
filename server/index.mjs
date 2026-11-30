import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../web/dist');
const port = Number(process.env.PORT || 3000);
const sarvamKey = process.env.SARVAM_API_KEY?.trim();
const sarvamBaseUrl = process.env.SARVAM_API_BASE_URL?.trim().replace(/\/+$/, '') || 'https://api.sarvam.ai';
const coachBaseUrl = process.env.SPOTTER_COACH_API_BASE_URL?.trim().replace(/\/+$/, '');
const coachToken = process.env.SPOTTER_COACH_ACCESS_TOKEN?.trim();
const ttsSpeaker = process.env.SARVAM_TTS_SPEAKER?.trim() || 'simran_enhi_customer';
const requestsByAddress = new Map();
const contentTypes = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.png': 'image/png', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8' };
// SPT-39: Digital Asset Links let the `ai.spotter.web` Trusted Web Activity hide the URL bar.
// The fingerprint is the public SHA-256 of the upload certificate; ANDROID_CERT_SHA256 (comma-separated) overrides it.
const twaPackage = 'ai.spotter.web';
const twaFingerprints = (process.env.ANDROID_CERT_SHA256?.trim() || '73:10:F5:48:A6:08:7F:75:6E:88:38:51:A3:11:EB:14:49:05:ED:8E:9F:05:EA:C1:D6:A6:2F:C3:2B:49:01:0B')
  .split(',').map((value) => value.trim().toUpperCase()).filter(Boolean);
const assetLinks = [{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: twaPackage, sha256_cert_fingerprints: twaFingerprints } }];
const keyterms = ['pec fly', 'chest', 'shoulder', 'biceps', 'triceps', 'forearm', 'wrist', 'elbow', 'seated cable row', 'warm-up', 'set', 'rep', 'rest', 'SpotterAI'];

function send(response, status, body, type = 'application/json; charset=utf-8') {
  response.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  response.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

function rateLimited(request, kind, limit) {
  const address = request.socket.remoteAddress || 'unknown';
  const minute = Math.floor(Date.now() / 60_000);
  const id = `${address}:${kind}`;
  const previous = requestsByAddress.get(id);
  const count = previous?.minute === minute ? previous.count : 0;
  requestsByAddress.set(id, { minute, count: count + 1 });
  if (requestsByAddress.size > 1_000) requestsByAddress.clear();
  return count >= limit;
}

async function readBody(request, maximumBytes) {
  if (Number(request.headers['content-length'] || 0) > maximumBytes) throw new Error('Request too large');
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > maximumBytes) throw new Error('Request too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function readJson(request, maximumBytes) {
  return JSON.parse((await readBody(request, maximumBytes)).toString('utf8'));
}

function withTimeout(ms) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), ms);
  return { controller, done: () => clearTimeout(timeout) };
}

async function coach(request, response) {
  if (!coachBaseUrl || !coachToken) return send(response, 503, { error: 'Key not set' });
  if (rateLimited(request, 'coach', 10)) return send(response, 429, { error: 'Too many coach requests' });
  let input;
  try { input = await readJson(request, 16_384); } catch { return send(response, 400, { error: 'Invalid request' }); }
  if (!input || typeof input !== 'object' ||
      !['grounded-coach', 'workout-turn'].includes(input.route) ||
      !input.request || typeof input.request !== 'object' || Array.isArray(input.request)) {
    return send(response, 400, { error: 'Invalid request' });
  }
  const timeout = withTimeout(12_000);
  try {
    const upstream = await fetch(`${coachBaseUrl}/${input.route}`, {
      method: 'POST', signal: timeout.controller.signal,
      headers: { Authorization: `Bearer ${coachToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(input.request),
    });
    if (upstream.status === 400) return send(response, 400, { error: 'Invalid coach request' });
    if (upstream.status === 429) return send(response, 429, { error: 'Coach rate limit reached' });
    if (!upstream.ok) throw new Error('Coach upstream failure');
    const result = await upstream.json();
    if (!result || typeof result !== 'object') throw new Error('Invalid coach response');
    return send(response, 200, result);
  } catch { return send(response, 502, { error: 'Coach unavailable. Workout controls remain available.' }); }
  finally { timeout.done(); }
}

async function speechToText(request, response) {
  if (!sarvamKey) return send(response, 503, { error: 'Key not set' });
  if (rateLimited(request, 'stt', 20)) return send(response, 429, { error: 'Too many speech requests' });
  const mime = String(request.headers['content-type'] || '').toLowerCase();
  if (!/^audio\/(webm|ogg|mp4|mpeg|wav)(?:;|$)/.test(mime)) return send(response, 415, { error: 'Unsupported audio format' });
  let bytes;
  try { bytes = await readBody(request, 8 * 1024 * 1024); } catch { return send(response, 413, { error: 'Audio too large' }); }
  if (bytes.length < 100) return send(response, 400, { error: 'Audio is empty' });
  const audioType = mime.split(';')[0];
  const extension = { 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'mp4', 'audio/mpeg': 'mp3', 'audio/wav': 'wav' }[audioType] || 'webm';
  const form = new FormData();
  form.append('file', new Blob([bytes], { type: audioType }), `turn.${extension}`);
  form.append('model', 'saaras:v4');
  form.append('mode', 'codemix');
  form.append('keyterms', JSON.stringify(keyterms));
  const timeout = withTimeout(15_000);
  try {
    const upstream = await fetch(`${sarvamBaseUrl}/speech-to-text`, {
      method: 'POST', signal: timeout.controller.signal,
      headers: { 'api-subscription-key': sarvamKey }, body: form,
    });
    if (!upstream.ok) throw new Error('STT upstream failure');
    const result = await upstream.json();
    if (typeof result?.transcript !== 'string') throw new Error('Invalid STT response');
    return send(response, 200, { transcript: result.transcript.trim(), languageCode: typeof result.language_code === 'string' ? result.language_code : null });
  } catch { return send(response, 502, { error: 'Speech recognition unavailable' }); }
  finally { timeout.done(); }
}

// Natural voice for lines that are not pre-rendered (numbers, LLM replies): Google Cloud
// Text-to-Speech with the same voice as the clips. On Cloud Run the token comes from the
// metadata server; locally set GOOGLE_TTS_ACCESS_TOKEN. Results are cached in memory.
const googleVoice = process.env.SPOTTER_TTS_VOICE?.trim() || 'en-IN-Chirp3-HD-Sulafat';
const googleTtsCache = new Map();
let googleToken = { value: process.env.GOOGLE_TTS_ACCESS_TOKEN?.trim() || null, expiresAt: Number.POSITIVE_INFINITY };
async function googleAccessToken() {
  if (googleToken.value && Date.now() < googleToken.expiresAt - 60_000) return googleToken.value;
  const reply = await fetch('http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token', {
    headers: { 'Metadata-Flavor': 'Google' }, signal: AbortSignal.timeout(1_500),
  });
  if (!reply.ok) throw new Error('No Google credentials');
  const body = await reply.json();
  googleToken = { value: body.access_token, expiresAt: Date.now() + body.expires_in * 1_000 };
  return googleToken.value;
}
async function googleSpeech(text) {
  const cached = googleTtsCache.get(text);
  if (cached) return cached;
  const token = await googleAccessToken();
  const reply = await fetch('https://texttospeech.googleapis.com/v1/text:synthesize', {
    method: 'POST', signal: AbortSignal.timeout(6_000),
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ input: { text }, voice: { languageCode: 'en-IN', name: googleVoice }, audioConfig: { audioEncoding: 'MP3', speakingRate: 1.05 } }),
  });
  if (!reply.ok) throw new Error(`Google TTS ${reply.status}`);
  const audio = Buffer.from((await reply.json()).audioContent, 'base64');
  if (googleTtsCache.size >= 300) googleTtsCache.delete(googleTtsCache.keys().next().value);
  googleTtsCache.set(text, audio);
  return audio;
}

async function textToSpeech(request, response) {
  if (!sarvamKey) {
    if (rateLimited(request, 'tts', 30)) return send(response, 429, { error: 'Too many speech requests' });
    let input;
    try { input = await readJson(request, 2_048); } catch { return send(response, 400, { error: 'Invalid request' }); }
    if (typeof input?.text !== 'string' || !input.text.trim() || input.text.length > 500) return send(response, 400, { error: 'Invalid request' });
    try {
      const audio = await googleSpeech(input.text.trim());
      response.writeHead(200, { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      return response.end(audio);
    } catch { return send(response, 503, { error: 'Speech playback unavailable' }); }
  }
  if (rateLimited(request, 'tts', 20)) return send(response, 429, { error: 'Too many speech requests' });
  let input;
  try { input = await readJson(request, 2_048); } catch { return send(response, 400, { error: 'Invalid request' }); }
  if (typeof input?.text !== 'string' || !input.text.trim() || input.text.length > 500 ||
      !['en-IN', 'hi-IN'].includes(input.languageCode)) return send(response, 400, { error: 'Invalid request' });
  const timeout = withTimeout(15_000);
  response.once('close', () => timeout.controller.abort());
  try {
    const upstream = await fetch(`${sarvamBaseUrl}/text-to-speech/stream`, {
      method: 'POST', signal: timeout.controller.signal,
      headers: { 'api-subscription-key': sarvamKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: input.text.trim(), language_code: input.languageCode, model: 'bulbul:v4-flash', speaker: ttsSpeaker, output_audio_codec: 'mp3' }),
    });
    if (!upstream.ok || !upstream.body) throw new Error('TTS upstream failure');
    response.writeHead(200, { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    await pipeline(Readable.fromWeb(upstream.body), response);
  } catch { if (!response.headersSent) send(response, 502, { error: 'Speech playback unavailable' }); else response.destroy(); }
  finally { timeout.done(); }
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url || '/', 'http://localhost');
  if (request.method === 'GET' && url.pathname === '/api/config') return send(response, 200, {
    coachReady: Boolean(coachBaseUrl && coachToken), sttReady: Boolean(sarvamKey), ttsReady: Boolean(sarvamKey),
  });
  if (request.method === 'GET' && url.pathname === '/.well-known/assetlinks.json') return send(response, 200, assetLinks);
  if (request.method === 'GET' && url.pathname === '/api/health') return send(response, 200, { status: 'ready' });
  if (request.method === 'POST' && url.pathname === '/api/coach') return coach(request, response);
  if (request.method === 'POST' && url.pathname === '/api/stt') return speechToText(request, response);
  if (request.method === 'POST' && url.pathname === '/api/tts') return textToSpeech(request, response);
  if (request.method !== 'GET' && request.method !== 'HEAD') return send(response, 405, { error: 'Method not allowed' });
  let candidate;
  try { candidate = path.resolve(root, `.${decodeURIComponent(url.pathname)}`); }
  catch { return send(response, 400, { error: 'Invalid path' }); }
  if (!candidate.startsWith(root + path.sep) && candidate !== root) return send(response, 404, { error: 'Not found' });
  let file = candidate;
  try { if (!(await stat(file)).isFile()) file = path.join(root, 'index.html'); }
  catch { file = path.join(root, 'index.html'); }
  try { send(response, 200, request.method === 'HEAD' ? '' : await readFile(file), contentTypes[path.extname(file)] || 'application/octet-stream'); }
  catch { send(response, 404, { error: 'Not found' }); }
});

server.listen(port, '0.0.0.0', () => console.log(`SpotterAI web listening on ${port}`));
