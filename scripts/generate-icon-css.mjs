import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';

const projectDirectory = resolve(import.meta.dirname, '..');
const sourceDirectory = resolve(projectDirectory, 'src');
const fontAwesomeCssPath = resolve(
    projectDirectory,
    'node_modules',
    '@fortawesome',
    'fontawesome-free',
    'css',
    'fontawesome.min.css'
);
const outputPath = resolve(sourceDirectory, 'styles', 'redesign', 'icons.css');
const sourceExtensions = new Set(['.html', '.js', '.ts', '.vue']);
const utilityClasses = new Set(['spin']);

function walk(directory) {
    return readdirSync(directory).flatMap((name) => {
        const path = resolve(directory, name);
        return statSync(path).isDirectory() ? walk(path) : [path];
    });
}

const iconNames = new Set();
for (const file of walk(sourceDirectory)) {
    if (!sourceExtensions.has(extname(file))) continue;
    const source = readFileSync(file, 'utf8');
    for (const match of source.matchAll(/\bfa-([a-z0-9-]+)\b/g)) {
        if (!utilityClasses.has(match[1])) iconNames.add(match[1]);
    }
}

const upstreamCss = readFileSync(fontAwesomeCssPath, 'utf8');
const rules = [];
for (const match of upstreamCss.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selectors = match[1].split(',').map(selector => selector.trim());
    const matchedNames = [...iconNames].filter(name => selectors.includes(`.fa-${name}`));
    if (matchedNames.length === 0) continue;
    rules.push(`${matchedNames.map(name => `.fa-${name}`).join(',')}{${match[2]}}`);
    matchedNames.forEach(name => iconNames.delete(name));
}

if (iconNames.size > 0) {
    throw new Error(`Icone Font Awesome non risolte: ${[...iconNames].sort().join(', ')}`);
}

const uniqueRules = [...new Set(rules)].sort();
const css = `/* Generato da scripts/generate-icon-css.mjs. Non modificare a mano. */
@import '@fortawesome/fontawesome-free/css/solid.min.css';

.fa-solid,.fas,.fa {
  --_fa-family: var(--fa-family, var(--fa-style-family, 'Font Awesome 7 Free'));
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  display: var(--fa-display, inline-block);
  font-family: var(--_fa-family);
  font-feature-settings: normal;
  font-style: normal;
  font-synthesis: none;
  font-variant: normal;
  font-weight: var(--fa-style, 900);
  line-height: 1;
  text-align: center;
  text-rendering: auto;
  width: var(--fa-width, 1.25em);
}

:is(.fas,.fa-solid,.fa)::before { content: var(--fa)/""; }
@supports not (content: ""/"") {
  :is(.fas,.fa-solid,.fa)::before { content: var(--fa); }
}

.fa-spin { animation: fa-spin 2s infinite linear; }
@keyframes fa-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) {
  .fa-spin { animation-duration: 2s !important; animation-iteration-count: infinite !important; }
}

${uniqueRules.join('\n')}
`;

writeFileSync(outputPath, css, 'utf8');
console.log(`CSS icone generato: ${uniqueRules.length} regole, ${Buffer.byteLength(css)} byte.`);
