import { execFile, spawn, spawnSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const STARTUP_SETTLE_MS = 8_000;
const IDLE_SAMPLE_MS = 5_000;

if (process.platform !== 'win32') {
    console.log('Misurazione pacchetto ignorata: richiede Windows.');
    process.exit(0);
}

const executablePath = process.argv[2]
    ? resolve(process.argv[2])
    : resolve(import.meta.dirname, '..', 'dist', 'win-unpacked', 'Black Room.exe');
const userDataPath = await mkdtemp(join(tmpdir(), 'black-room-measure-'));
const powershellPath = join(
    process.env.SystemRoot || 'C:\\Windows',
    'System32',
    'WindowsPowerShell',
    'v1.0',
    'powershell.exe'
);
let child;

const delay = (milliseconds) => new Promise(resolveDelay => setTimeout(resolveDelay, milliseconds));

async function processSnapshot() {
    const command = [
        'Get-CimInstance Win32_Process',
        '| Select-Object ProcessId,ParentProcessId,Name,WorkingSetSize,PrivatePageCount,KernelModeTime,UserModeTime',
        '| ConvertTo-Json -Compress'
    ].join(' ');
    const { stdout } = await execFileAsync(powershellPath, [
        '-NoLogo',
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        command
    ], { windowsHide: true, maxBuffer: 4 * 1024 * 1024 });
    const parsed = JSON.parse(stdout);
    return Array.isArray(parsed) ? parsed : [parsed];
}

function descendantsOf(processes, rootPid) {
    const selected = new Set([rootPid]);
    let added = true;
    while (added) {
        added = false;
        for (const process of processes) {
            if (selected.has(Number(process.ParentProcessId)) && !selected.has(Number(process.ProcessId))) {
                selected.add(Number(process.ProcessId));
                added = true;
            }
        }
    }
    return processes.filter(process => selected.has(Number(process.ProcessId)));
}

function cpuTicks(process) {
    return Number(process.KernelModeTime || 0) + Number(process.UserModeTime || 0);
}

try {
    child = spawn(executablePath, [`--user-data-dir=${userDataPath}`], {
        env: { ...process.env, NODE_ENV: 'production' },
        stdio: 'ignore',
        windowsHide: true
    });

    await delay(STARTUP_SETTLE_MS);
    if (child.exitCode !== null) {
        throw new Error(`Black Room si e chiusa durante l'avvio con codice ${child.exitCode}.`);
    }

    const before = descendantsOf(await processSnapshot(), child.pid);
    const sampleStartedAt = performance.now();
    await delay(IDLE_SAMPLE_MS);
    const elapsedSeconds = (performance.now() - sampleStartedAt) / 1_000;
    const after = descendantsOf(await processSnapshot(), child.pid);
    const beforeByPid = new Map(before.map(process => [Number(process.ProcessId), process]));
    const logicalProcessors = Math.max(1, Number(process.env.NUMBER_OF_PROCESSORS) || 1);

    let workingSetBytes = 0;
    let privateBytes = 0;
    let cpuSeconds = 0;
    const rows = after.map(process => {
        const pid = Number(process.ProcessId);
        const workingBytes = Number(process.WorkingSetSize || 0);
        const processPrivateBytes = Number(process.PrivatePageCount || 0);
        const previous = beforeByPid.get(pid);
        const processCpuSeconds = previous
            ? Math.max(0, cpuTicks(process) - cpuTicks(previous)) / 10_000_000
            : 0;
        workingSetBytes += workingBytes;
        privateBytes += processPrivateBytes;
        cpuSeconds += processCpuSeconds;
        return {
            pid,
            name: process.Name,
            workingSetMB: Number((workingBytes / 1024 / 1024).toFixed(1)),
            privateMB: Number((processPrivateBytes / 1024 / 1024).toFixed(1)),
            cpuSeconds: Number(processCpuSeconds.toFixed(3))
        };
    }).sort((left, right) => right.workingSetMB - left.workingSetMB);

    console.table(rows);
    console.log(JSON.stringify({
        startupSettleMs: STARTUP_SETTLE_MS,
        sampleSeconds: Number(elapsedSeconds.toFixed(2)),
        processCount: rows.length,
        workingSetMB: Number((workingSetBytes / 1024 / 1024).toFixed(1)),
        privateMB: Number((privateBytes / 1024 / 1024).toFixed(1)),
        idleCpuPercentAllLogical: Number((
            100 * cpuSeconds / elapsedSeconds / logicalProcessors
        ).toFixed(2)),
        logicalProcessors
    }, null, 2));
} finally {
    if (child?.pid) {
        spawnSync('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], {
            stdio: 'ignore',
            windowsHide: true
        });
    }
    await delay(1_000);
    await rm(userDataPath, {
        recursive: true,
        force: true,
        maxRetries: 5,
        retryDelay: 250
    });
}
