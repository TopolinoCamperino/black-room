import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const projectDirectory = resolve(scriptDirectory, '..');
const outputPath = resolve(
    projectDirectory,
    'src',
    'types',
    'database.generated.ts'
);
const cliPath = resolve(
    projectDirectory,
    'node_modules',
    'supabase',
    'dist',
    'supabase.js'
);
const checkOnly = process.argv.includes('--check');
const source = process.argv.includes('--linked') ? '--linked' : '--local';

function normalizeGeneratedTypes(generatedTypes) {
    const internalMetadataStart = generatedTypes.indexOf(
        '  // Allows to automatically instantiate createClient'
    );
    const publicSchemaStart = generatedTypes.indexOf(
        '  public:',
        internalMetadataStart
    );

    if (internalMetadataStart >= 0 && publicSchemaStart > internalMetadataStart) {
        generatedTypes =
            generatedTypes.slice(0, internalMetadataStart) +
            generatedTypes.slice(publicSchemaStart);
    }

    return `${generatedTypes.trimEnd()}\n`;
}

if (!outputPath.startsWith(`${projectDirectory}${sep}`)) {
    throw new Error('Il percorso di output dei tipi non appartiene al progetto.');
}

const result = spawnSync(
    process.execPath,
    [
        cliPath,
        'gen',
        'types',
        source,
        '--lang=typescript',
        '--schema',
        'public'
    ],
    {
        cwd: projectDirectory,
        encoding: 'utf8',
        maxBuffer: 10 * 1024 * 1024
    }
);

if (result.status !== 0) {
    process.stderr.write(
        result.stderr || result.stdout || 'Generazione dei tipi Supabase fallita.\n'
    );
    process.exit(result.status || 1);
}

if (!result.stdout.startsWith('export type Json')) {
    throw new Error('La CLI Supabase ha restituito un output inatteso.');
}

const generatedTypes = normalizeGeneratedTypes(result.stdout);

if (checkOnly) {
    const currentTypes = existsSync(outputPath)
        ? readFileSync(outputPath, 'utf8')
        : null;

    if (currentTypes !== generatedTypes) {
        process.stderr.write(
            'I tipi Supabase versionati non corrispondono allo schema remoto.\n'
        );
        process.exit(1);
    }

    console.log('I tipi Supabase sono aggiornati.');
} else {
    writeFileSync(outputPath, generatedTypes, 'utf8');
    console.log(`Tipi Supabase aggiornati: ${outputPath}`);
}
