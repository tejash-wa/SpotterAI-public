// SPT-47: pre-render every fixed coach line to an MP3 so the phone plays a natural
// voice in tens of milliseconds instead of waiting seconds for live synthesis.
//
// Usage: npm run cues:render            (renders missing clips only)
//        npm run cues:render -- --dry   (lists lines, calls nothing)
//
// Lines come from the brain's public surface: every exercise pack's three hows,
// fault probes, fix focus lines and analogies, plus every `brainLines` entry.
// Auth uses the developer's gcloud login (`gcloud auth print-access-token`); the
// token lives only in this process and is never written to disk.
//
// Output: web/public/cues/<sha1(text)>.mp3 and web/public/cues/manifest.json, which
// maps exact text → file so the web client can look clips up synchronously.
import { Buffer } from 'node:buffer';
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { brainLines, exercisePacks } from '../src/brain/index.ts';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(repoRoot, 'web', 'public', 'cues');
const project = process.env.CUES_GCP_PROJECT; // your GCP project with Text-to-Speech enabled
// Chirp 3 HD "Sulafat" is Google's "warm" en-IN voice; override with CUES_VOICE.
const voiceName = process.env.CUES_VOICE || 'en-IN-Chirp3-HD-Sulafat';
const speakingRate = Number(process.env.CUES_RATE || 1.05);
const dryRun = process.argv.includes('--dry');

export function cueKey(text) {
  return createHash('sha1').update(text).digest('hex');
}

export function collectLines() {
  const lines = new Set(Object.values(brainLines));
  for (const pack of exercisePacks) {
    lines.add(pack.how.movement);
    pack.how.position.forEach((line) => lines.add(line));
    lines.add(pack.how.mentalCue);
    for (const fault of pack.faults) {
      lines.add(fault.probe);
      lines.add(fault.fix.focus);
      lines.add(fault.fix.analogy);
    }
  }
  return [...lines].map((text) => text.trim()).filter(Boolean).sort();
}

function gcloud() {
  if (process.env.GCLOUD_BIN) return process.env.GCLOUD_BIN;
  return process.platform === 'win32' ? 'gcloud.cmd' : 'gcloud';
}

function accessToken() {
  // Quoted so an install path with spaces ("Cloud SDK") survives the Windows shell.
  return execSync(`"${gcloud()}" auth print-access-token`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
}

async function synthesize(text, token) {
  const response = await fetch('https://texttospeech.googleapis.com/v1/text:synthesize', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'x-goog-user-project': project, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      input: { text },
      voice: { languageCode: 'en-IN', name: voiceName },
      audioConfig: { audioEncoding: 'MP3', speakingRate, sampleRateHertz: 24_000 },
    }),
  });
  if (!response.ok) throw new Error(`TTS ${response.status}: ${(await response.text()).slice(0, 300)}`);
  const { audioContent } = await response.json();
  return Buffer.from(audioContent, 'base64');
}

async function main() {
  const lines = collectLines();
  if (dryRun) { lines.forEach((line) => console.log(`${cueKey(line)}  ${line}`)); return; }
  await mkdir(outDir, { recursive: true });
  const manifestPath = path.join(outDir, 'manifest.json');
  const previous = existsSync(manifestPath) ? JSON.parse(await readFile(manifestPath, 'utf8')) : { clips: {} };
  const clips = {};
  let token = null;
  let rendered = 0;
  for (const text of lines) {
    const file = `${cueKey(text)}.mp3`;
    const target = path.join(outDir, file);
    // A clip is reused only when it exists and was rendered with the same voice.
    if (existsSync(target) && previous.voice === voiceName) { clips[text] = file; continue; }
    if (!project) throw new Error('Set CUES_GCP_PROJECT to your GCP project ID before rendering clips.');
    token ??= accessToken();
    await writeFile(target, await synthesize(text, token));
    clips[text] = file;
    rendered += 1;
    console.log(`rendered ${file}  ${text}`);
  }
  const manifest = { version: 1, voice: voiceName, speakingRate, clips };
  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`${lines.length} lines, ${rendered} rendered, ${lines.length - rendered} reused · voice ${voiceName}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
