import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const cliPath = resolve(
    import.meta.dirname,
    '..',
    'node_modules',
    'supabase',
    'dist',
    'supabase.js'
);
const result = spawnSync(
    process.execPath,
    [cliPath, 'db', 'diff', '--local', '--schema', 'public'],
    { encoding: 'utf8', windowsHide: true }
);

if (result.error) throw result.error;
if (result.status !== 0) {
    process.stderr.write(result.stderr || result.stdout || 'Errore Supabase db diff.');
    throw new Error(`Supabase db diff terminato con codice ${result.status}`);
}

const output = result.stdout.trim();
let drift = output;
try {
    const payload = JSON.parse(output);
    if (typeof payload.diff === 'string') drift = payload.diff.trim();
} catch {
    // Le versioni CLI precedenti emettono direttamente il SQL del diff.
}
if (drift) {
    console.error(drift);
    throw new Error('Drift Supabase rilevato: creare una migrazione prima del commit.');
}

console.log('Schema Supabase allineato alle migrazioni: nessun drift locale.');
