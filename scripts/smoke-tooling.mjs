import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { resolve } from 'node:path';

const projectDirectory = resolve(import.meta.dirname, '..');
const rendererPort = 15_173;
const rendererOrigin = `http://127.0.0.1:${rendererPort}`;
const vitePath = resolve(projectDirectory, 'node_modules', 'vite', 'bin', 'vite.js');
const output = [];

const renderer = spawn(process.execPath, [
    vitePath, '--host', '127.0.0.1', '--port', String(rendererPort)
], {
    cwd: projectDirectory,
    env: process.env,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true
});
for (const stream of [renderer.stdout, renderer.stderr]) {
    stream.on('data', (chunk) => output.push(String(chunk)));
}

async function waitFor(url, timeoutMs = 20_000) {
    const deadline = Date.now() + timeoutMs;
    let lastError;
    while (Date.now() < deadline) {
        try {
            const response = await fetch(url);
            if (response.ok) return response;
            lastError = new Error(`${url}: HTTP ${response.status}`);
        } catch (error) {
            lastError = error;
        }
        await new Promise((resolveWait) => setTimeout(resolveWait, 150));
    }
    throw lastError ?? new Error(`Timeout durante l'attesa di ${url}`);
}

async function stop() {
    if (renderer.exitCode !== null) return;
    renderer.kill('SIGTERM');
    await Promise.race([
        once(renderer, 'exit'),
        new Promise((resolveWait) => setTimeout(resolveWait, 3_000))
    ]);
    if (renderer.exitCode === null) renderer.kill('SIGKILL');
}

try {
    const response = await waitFor(`${rendererOrigin}/`);
    const page = await response.text();
    if (!page.includes('/app/bootstrap.ts')) {
        throw new Error('Vite non sta servendo il bootstrap TypeScript.');
    }

    const legacyApi = await fetch(`${rendererOrigin}/api/config/supabase`);
    const contentType = legacyApi.headers.get('content-type') ?? '';
    if (contentType.includes('application/json')) {
        throw new Error('Il renderer espone ancora il vecchio proxy API.');
    }

    console.log('Smoke tooling superato: Vite operativo senza API o proxy Express locale.');
} catch (error) {
    if (output.length) process.stderr.write(output.join('').slice(-8_000));
    throw error;
} finally {
    await stop();
}
