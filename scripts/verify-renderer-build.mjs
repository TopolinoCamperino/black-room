import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, extname, resolve } from 'node:path';
import { isProfileCoverAsset, MAX_PROFILE_COVER_BYTES } from './profile-cover-budget.mjs';

const projectDirectory = resolve(import.meta.dirname, '..');
const rendererDirectory = resolve(projectDirectory, 'renderer-dist');
const requiredPages = [
    'index.html',
    'confirm-email.html',
    'reset-password.html'
];
const requiredHostingFiles = ['_headers'];
const performanceBudgets = {
    rendererBytes: 2_200_000,
    appBundleBytes: 260_000,
    stylesheetBytes: 180_000
};

function walk(directory) {
    return readdirSync(directory).flatMap((name) => {
        const path = resolve(directory, name);
        return statSync(path).isDirectory() ? walk(path) : [path];
    });
}

for (const page of requiredPages) {
    const htmlPath = resolve(rendererDirectory, page);
    if (!existsSync(htmlPath)) {
        throw new Error(`Pagina renderer mancante: ${page}`);
    }

    const html = readFileSync(htmlPath, 'utf8');
    if (/\.(?:ts|tsx)(?:["'])/.test(html) || html.includes('src/js/app.js')) {
        throw new Error(`La pagina ${page} contiene riferimenti sorgente non compilati.`);
    }

    const assetReferences = html.matchAll(/(?:src|href)=["']([^"']+)["']/g);
    for (const [, reference] of assetReferences) {
        if (!reference.startsWith('./')) continue;
        const cleanReference = reference.split(/[?#]/, 1)[0];
        const assetPath = resolve(dirname(htmlPath), cleanReference);
        if (!existsSync(assetPath)) {
            throw new Error(`Asset mancante in ${page}: ${reference}`);
        }
    }
}

for (const file of requiredHostingFiles) {
    if (!existsSync(resolve(rendererDirectory, file))) {
        throw new Error(`Configurazione hosting mancante dal renderer: ${file}`);
    }
}

const forbiddenNames = new Set(['.env', 'server-logs.txt']);
const files = walk(rendererDirectory);
let rendererBytes = 0;
let profileCoverBytes = 0;
for (const file of files) {
    const bytes = statSync(file).size;
    if (isProfileCoverAsset(file)) {
        profileCoverBytes += bytes;
    } else {
        rendererBytes += bytes;
    }
}
if (rendererBytes > performanceBudgets.rendererBytes) {
    throw new Error(
        `Il renderer supera il budget di ${performanceBudgets.rendererBytes} byte: ${rendererBytes}.`
    );
}
if (profileCoverBytes > MAX_PROFILE_COVER_BYTES) {
    throw new Error(
        `Le cover profilo superano il budget di ${MAX_PROFILE_COVER_BYTES} byte: ${profileCoverBytes}.`
    );
}
const appBundle = files.find(file => /[\\/]assets[\\/]app-[^\\/]+\.js$/i.test(file));
if (!appBundle) {
    throw new Error('Bundle principale app-* mancante dal renderer.');
}
if (statSync(appBundle).size > performanceBudgets.appBundleBytes) {
    throw new Error(
        `Il bundle principale supera il budget di ${performanceBudgets.appBundleBytes} byte.`
    );
}
const oversizedStylesheet = files.find(file => (
    extname(file) === '.css' && statSync(file).size > performanceBudgets.stylesheetBytes
));
if (oversizedStylesheet) {
    throw new Error(
        `Foglio di stile oltre il budget di ${performanceBudgets.stylesheetBytes} byte: ${oversizedStylesheet}`
    );
}
for (const deferredFeature of ['effects', 'celebrations']) {
    if (!files.some(file => new RegExp(`[\\\\/]${deferredFeature}-[^\\\\/]+\\.js$`, 'i').test(file))) {
        throw new Error(`Chunk differito ${deferredFeature} mancante dal renderer.`);
    }
}
const directorsAsset = files.find(file => /directors-summary-[^\\/]+\.json$/i.test(file));
if (!directorsAsset) {
    throw new Error('Indice pubblico dei registi mancante dal renderer compilato.');
}
if (statSync(directorsAsset).size > 100_000) {
    throw new Error('L’indice pubblico dei registi supera il budget di 100 KB.');
}
if (files.some(file => /directors-database-[^\\/]+\.json$/i.test(file))) {
    throw new Error('Il database completo dei registi non deve essere incluso nel renderer.');
}
const unusedIconFont = files.find(file => /fa-(?:brands|regular|v4compatibility)-[^\\/]+\.woff2$/i.test(file));
if (unusedIconFont) {
    throw new Error(`Font icone inutilizzato incluso nel renderer: ${unusedIconFont}`);
}
const legacyFont = files.find(file => extname(file) === '.woff');
if (legacyFont) {
    throw new Error(`Fallback WOFF legacy incluso nel renderer: ${legacyFont}`);
}
const forbiddenFile = files.find((file) =>
    forbiddenNames.has(file.split(/[\\/]/).at(-1)) ||
    ['.db', '.sqlite', '.sqlite3', '.map'].includes(extname(file))
);
if (forbiddenFile) {
    throw new Error(`File vietato nel renderer compilato: ${forbiddenFile}`);
}

const javascript = files
    .filter((file) => extname(file) === '.js')
    .map((file) => readFileSync(file, 'utf8'))
    .join('\n');
if (/SUPABASE_SERVICE_KEY|serviceSupabase|supabaseAdmin/.test(javascript)) {
    throw new Error('Il renderer compilato contiene riferimenti service-role.');
}
if (/https?:\/\/(?:localhost|127\.0\.0\.1):3000/.test(javascript)) {
    throw new Error('Il renderer compilato contiene ancora il server locale Express.');
}

console.log(
    'Build renderer verificata: asset completi, nessun file vietato o server Express; ' +
    `budget rispettati (${rendererBytes} byte renderer, ${profileCoverBytes} byte cover, ${statSync(appBundle).size} byte app).`
);
