import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const indexPath = fileURLToPath(new URL('../dist/AnimalDatabaseGameUI/browser/index.html', import.meta.url));
let html;

try {
  html = readFileSync(indexPath, 'utf8');
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`dist index check failed: could not read ${indexPath}: ${message}`);
  process.exit(1);
}

const stylesheetLinks = html.match(/<link\b[^>]*>/gi) ?? [];
const activeIndex = html.replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript\s*>/gi, '');
const activeStylesheetLinks = activeIndex.match(/<link\b[^>]*>/gi) ?? [];
const hasPlainStylesheetLink = activeStylesheetLinks.some((link) => (
  /\brel\s*=\s*(['"])stylesheet\1/i.test(link)
  && /\bhref\s*=\s*(['"])styles-[^"'<>]+\.css\1/i.test(link)
  && !/\bmedia\s*=/i.test(link)
));
const errors = [];

if (html.includes('data-beasties-media')) {
  errors.push('found data-beasties-media in the generated index.html');
}

if (stylesheetLinks.some((link) => (
  /\brel\s*=\s*(['"])stylesheet\1/i.test(link)
  && /\bmedia\s*=\s*(['"])print\1/i.test(link)
))) {
  errors.push('found a stylesheet link with media="print"');
}

if (/<script\b(?![^>]*\bsrc\s*=)[^>]*>/i.test(html)) {
  errors.push('found an inline <script> without a src attribute');
}

if (!/<base\b[^>]*\bhref\s*=\s*(['"])\/game\/\1[^>]*>/i.test(html)) {
  errors.push('missing <base href="/game/">');
}

if (!hasPlainStylesheetLink) {
  errors.push('missing a plain stylesheet link to styles-*.css');
}

if (errors.length > 0) {
  console.error(`dist index check failed:\n- ${errors.join('\n- ')}`);
  process.exit(1);
}

console.log('dist index check passed: /game/ base, normal hashed stylesheet link, and no Beasties media or inline scripts.');