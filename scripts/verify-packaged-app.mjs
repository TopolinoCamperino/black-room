import {
    existsSync,
    mkdtempSync,
    readFileSync,
    readdirSync,
    rmSync,
    statSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { extractAll, listPackage } from '@electron/asar';
import { isProfileCoverAsset, MAX_PROFILE_COVER_BYTES } from './profile-cover-budget.mjs';

const projectRoot = resolve(import.meta.dirname, '..');
const executablePath = resolve(projectRoot, 'dist', 'win-unpacked', 'Black Room.exe');
const asarPath = resolve(projectRoot, 'dist', 'win-unpacked', 'resources', 'app.asar');
const MAX_ASAR_BYTES = 2_600_000;

function fail(message) {
    throw new Error(`Verifica pacchetto fallita: ${message}`);
}

if (!existsSync(executablePath) || !existsSync(asarPath)) {
    fail('eseguibile o archivio app.asar mancante; eseguire prima npm run pack-win.');
}

const entries = listPackage(asarPath)
    .map(entry => entry.replaceAll('\\', '/').replace(/^\/+/, ''));
const entrySet = new Set(entries);
const requiredEntries = [
    'electron-main.js',
    'electron-security.js',
    'preload.js',
    'package.json',
    'renderer-dist/index.html'
];

for (const entry of requiredEntries) {
    if (!entrySet.has(entry)) fail(`file runtime obbligatorio assente: ${entry}`);
}

const packagedNodeModules = entries.filter(entry => entry.startsWith('node_modules/'));
if (packagedNodeModules.length > 0) {
    fail(`dipendenze renderer duplicate in node_modules: ${packagedNodeModules.length} voci.`);
}

const localeDirectory = resolve(projectRoot, 'dist', 'win-unpacked', 'locales');
const packagedLocales = readdirSync(localeDirectory).sort();
const expectedLocales = ['en-US.pak', 'it.pak'];
if (packagedLocales.join(',') !== expectedLocales.join(',')) {
    fail(`localizzazioni Electron inattese: ${packagedLocales.join(', ')}`);
}

const forbiddenPaths = entries.filter(entry => (
    /(^|\/)\.env(?:\.|$)/i.test(entry) ||
    /(^|\/)(?:data|logs?|server)(?:\/|$)/i.test(entry) ||
    /\.(?:db|sqlite|sqlite3)$/i.test(entry) ||
    /^src\/(?:app|js|styles|types)(?:\/|$)/i.test(entry) ||
    /^renderer-dist\/.*\.map$/i.test(entry)
));

if (forbiddenPaths.length > 0) {
    fail(`file vietati inclusi:\n${forbiddenPaths.slice(0, 20).join('\n')}`);
}

const readableApplicationEntries = entries.filter(entry => (
    !entry.startsWith('node_modules/') &&
    /\.(?:c?js|mjs|html|css|json)$/i.test(entry)
));
const forbiddenContent = [
    ['chiave service-role', /SUPABASE_SERVICE_ROLE_KEY|\bservice_role\b|\bsb_secret_[A-Za-z0-9_-]{16,}/i],
    ['server Express locale', /localhost:3000|127\.0\.0\.1:3000/i]
];

const extractionPath = mkdtempSync(join(tmpdir(), 'black-room-package-check-'));
let packageConfig;
let profileCoverBytes = 0;
try {
    extractAll(asarPath, extractionPath);
    for (const entry of entries) {
        if (entry.startsWith('renderer-dist/assets/') && isProfileCoverAsset(entry)) {
            profileCoverBytes += statSync(resolve(extractionPath, entry)).size;
        }
    }
    for (const entry of readableApplicationEntries) {
        const content = readFileSync(resolve(extractionPath, entry), 'utf8');
        for (const [label, pattern] of forbiddenContent) {
            if (pattern.test(content)) fail(`${label} rilevato in ${entry}`);
        }
    }
    packageConfig = JSON.parse(
        readFileSync(resolve(extractionPath, 'package.json'), 'utf8')
    );
} finally {
    rmSync(extractionPath, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

if (packageConfig.main !== 'electron-main.js') {
    fail('entry point Electron inatteso nel package.json impacchettato.');
}

const executableSize = statSync(executablePath).size;
const asarSize = statSync(asarPath).size;
if (profileCoverBytes > MAX_PROFILE_COVER_BYTES) {
    fail(`le cover profilo superano il budget di ${MAX_PROFILE_COVER_BYTES} byte: ${profileCoverBytes}.`);
}
if (asarSize - profileCoverBytes > MAX_ASAR_BYTES) {
    fail(`app.asar supera il budget di ${MAX_ASAR_BYTES} byte per il runtime: ${asarSize - profileCoverBytes}.`);
}
console.log(
    `Pacchetto verificato: ${entries.length} voci ASAR, ` +
    `${readableApplicationEntries.length} file applicativi ispezionati, ` +
    `ASAR ${(asarSize / 1024 / 1024).toFixed(2)} MiB, ` +
    `eseguibile ${Math.round(executableSize / 1024 / 1024)} MiB.`
);
