import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

if (process.platform !== 'win32') {
    console.log('Smoke del pacchetto ignorato: richiede Windows.');
    process.exit(0);
}

const executablePath = resolve(import.meta.dirname, '..', 'dist', 'win-unpacked', 'Black Room.exe');
const userDataPath = await mkdtemp(join(tmpdir(), 'black-room-smoke-'));
const output = [];
let child;

try {
    child = spawn(executablePath, [`--user-data-dir=${userDataPath}`], {
        env: { ...process.env, NODE_ENV: 'production' },
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true
    });
    child.stdout.on('data', chunk => output.push(chunk.toString()));
    child.stderr.on('data', chunk => output.push(chunk.toString()));

    const outcome = await Promise.race([
        new Promise(resolveExit => child.once('exit', code => resolveExit({ exited: true, code }))),
        new Promise(resolveTimeout => setTimeout(() => resolveTimeout({ exited: false }), 6_000))
    ]);

    if (outcome.exited) {
        throw new Error(
            `l'app si e chiusa prematuramente con codice ${outcome.code}.\n${output.join('').slice(-4_000)}`
        );
    }

    console.log(`Smoke pacchetto superato: Black Room e rimasta attiva per 6 secondi (PID ${child.pid}).`);
} finally {
    if (child?.pid) {
        spawnSync('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], {
            stdio: 'ignore',
            windowsHide: true
        });
    }
    await new Promise(resolveDelay => setTimeout(resolveDelay, 1_000));
    await rm(userDataPath, {
        recursive: true,
        force: true,
        maxRetries: 5,
        retryDelay: 250
    });
}
