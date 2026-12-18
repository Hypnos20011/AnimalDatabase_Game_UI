import ts from 'typescript';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, relative } from 'node:path';

const projectRoot = fileURLToPath(new URL('../', import.meta.url));
const appRoot = join(projectRoot, 'src', 'app');
const violations = [];

function runtimeTypeScriptFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return runtimeTypeScriptFiles(path);
    return entry.isFile() && path.endsWith('.ts') && !path.endsWith('.spec.ts') ? [path] : [];
  });
}

function templateFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return templateFiles(path);
    return entry.isFile() && path.endsWith('.html') ? [path] : [];
  });
}

function scanTypeScriptFile(path) {
  const source = readFileSync(path, 'utf8');
  const sourceFile = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true);
  const file = relative(projectRoot, path);
  const scanString = (value, node) => {
    if (/\blegs?\b/i.test(value)) {
      const position = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
      violations.push(`${file}:${position.line + 1}: ${value}`);
    }
  };

  const visit = (node) => {
    const internalPropertyName = node.parent !== undefined
      && ((ts.isElementAccessExpression(node.parent) && node.parent.argumentExpression === node)
        || (ts.isPropertyAssignment(node.parent) && node.parent.name === node));
    if (!internalPropertyName && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))) {
      scanString(node.text, node);
    } else if (!internalPropertyName && ts.isTemplateExpression(node)) {
      scanString(node.head.text, node);
      for (const span of node.templateSpans) scanString(span.literal.text, span.literal);
    }
    ts.forEachChild(node, visit);
  };

  visit(sourceFile);
}

function quotedStrings(source) {
  const matches = source.match(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`/gs) ?? [];
  return matches.map((match) => {
    const value = match.slice(1, -1);
    return match.startsWith('`') ? value.replace(/\$\{[\s\S]*?\}/g, ' ') : value;
  });
}

function scanTemplate(path) {
  const template = readFileSync(path, 'utf8');
  const file = relative(projectRoot, path);
  const copy = [
    ...quotedStrings(template),
    template
      .replace(/\{\{[\s\S]*?\}\}/g, ' ')
      .replace(/@(?:else\s+if|if|for|else)\b[^{]*\{/g, ' ')
      .replace(/<[^>]*>/g, ' ')
      .replace(/[{}]/g, ' '),
  ];
  for (const value of copy) {
    if (/\blegs?\b/i.test(value)) violations.push(`${file}: ${value}`);
  }
}

for (const path of runtimeTypeScriptFiles(appRoot)) scanTypeScriptFile(path);
for (const path of templateFiles(appRoot)) scanTemplate(path);

if (violations.length) {
  console.error(`Player-facing route-word scan failed:\n- ${violations.join('\n- ')}`);
  process.exitCode = 1;
} else {
  console.log('Player-facing route-word scan passed for all Angular templates and runtime TypeScript copy.');
}