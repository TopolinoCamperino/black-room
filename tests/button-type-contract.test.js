import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const projectRoot = resolve(import.meta.dirname, '..');
const sourceRoots = [
    resolve(projectRoot, 'src/index.html'),
    resolve(projectRoot, 'src/app'),
    resolve(projectRoot, 'src/js')
];
const inspectedExtensions = new Set(['.html', '.vue', '.js', '.ts']);

function collectFiles(path) {
    if (!statSync(path).isDirectory()) return [path];
    return readdirSync(path, { withFileTypes: true }).flatMap(entry => {
        const child = join(path, entry.name);
        return entry.isDirectory() ? collectFiles(child) : [child];
    });
}

function buttonTags(source) {
    const tags = [];
    const lowerSource = source.toLowerCase();
    let cursor = 0;

    while ((cursor = lowerSource.indexOf('<button', cursor)) !== -1) {
        const boundary = lowerSource[cursor + '<button'.length];
        if (boundary && /[\w-]/.test(boundary)) {
            cursor += '<button'.length;
            continue;
        }

        let quote = null;
        let end = cursor + '<button'.length;
        for (; end < source.length; end += 1) {
            const character = source[end];
            if (quote) {
                if (character === quote) quote = null;
            } else if (character === '"' || character === "'") {
                quote = character;
            } else if (character === '>') {
                tags.push({ start: cursor, value: source.slice(cursor, end + 1) });
                end += 1;
                break;
            }
        }
        cursor = end;
    }

    return tags;
}

describe('contratto dei pulsanti', () => {
    it('dichiara sempre il tipo dei pulsanti nel renderer attivo', () => {
        const missingTypes = sourceRoots
            .flatMap(collectFiles)
            .filter(file => inspectedExtensions.has(extname(file)))
            .flatMap(file => {
                const source = readFileSync(file, 'utf8');
                return buttonTags(source)
                    .filter(tag => !/\btype\s*=/.test(tag.value))
                    .map(tag => {
                        const line = source.slice(0, tag.start).split('\n').length;
                        return `${relative(projectRoot, file)}:${line}`;
                    });
            });

        expect(missingTypes).toEqual([]);
    });
});
