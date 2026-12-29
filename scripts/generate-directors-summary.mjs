import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const projectDirectory = resolve(import.meta.dirname, '..');
const sourcePath = resolve(projectDirectory, 'data', 'directors-database.json');
const outputPath = resolve(projectDirectory, 'data', 'directors-summary.json');
const source = JSON.parse(readFileSync(sourcePath, 'utf8'));

if (!Array.isArray(source.directors) || source.directors.length === 0) {
    throw new Error('Il database dei registi non contiene una collezione valida.');
}

const directors = source.directors.map((director) => ({
    id: director.id,
    name: director.name,
    searchedName: director.searchedName || director.name,
    matchedName: director.matchedName || director.name,
    birthday: director.birthday || null,
    deathday: director.deathday || null,
    profilePath: director.profilePath || null,
    popularity: Number(director.popularity) || 0,
    directedMovieCount: Array.isArray(director.directedMovies)
        ? director.directedMovies.length
        : 0
}));

const uniqueIds = new Set(directors.map(director => director.id));
if (uniqueIds.size !== directors.length || directors.some(director => !director.id || !director.name)) {
    throw new Error('L’indice dei registi contiene record duplicati o incompleti.');
}

const serialized = `${JSON.stringify({ directors })}\n`;
writeFileSync(outputPath, serialized, 'utf8');
console.log(`Indice registi generato: ${directors.length} record, ${Buffer.byteLength(serialized)} byte.`);
