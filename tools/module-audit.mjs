import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { builtinModules, createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(import.meta.url);
const parser = process.env.PD_AUDIT_PARSER || 'data/module-audit/node_modules/typescript';
const ts = require(path.resolve(root, parser));
const builtins = new Set(builtinModules.map(specifier => specifier.replace(/^node:/, '')));
const generated = new Set(['context-data.js', 'palermo-data.js', 'props-data.js']);
const javascript = /\.[cm]?[jt]sx?$/i;
const repoFiles = [...new Set(execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
  cwd: root, encoding: 'utf8',
}).split('\0').filter(file => file && fs.existsSync(path.join(root, file))))].sort();
const files = repoFiles.filter(file => javascript.test(file));
const tracked = new Set(repoFiles);
const violations = [];

function layer(file) {
  if (generated.has(file)) return 'generated-data';
  if (file.startsWith('src/')) return 'game';
  if (file.startsWith('assets/')) return 'assets';
  if (file.startsWith('tools/build/')) return 'build';
  if (file.startsWith('tools/tests/')) return 'test';
  if (file.startsWith('tools/')) return 'tools';
  if (file.startsWith('relay/') || file.startsWith('relay-worker/')) return 'relay';
  return 'other';
}

function read(file) {
  return fs.readFileSync(path.join(root, file), 'utf8');
}

function resolve(from, specifier) {
  if (/^(?:https?:|data:|blob:|\/\/)/i.test(specifier)) return { resolution: 'url' };
  if (specifier.startsWith('node:') || builtins.has(specifier)) return { resolution: 'node' };
  if (!specifier.startsWith('.') && !specifier.startsWith('/')) return { resolution: 'bare' };
  const clean = specifier.split(/[?#]/, 1)[0];
  const base = clean.startsWith('/') ? clean.slice(1) : path.posix.normalize(path.posix.join(path.posix.dirname(from), clean));
  if (base.split('/').includes('node_modules')) return { resolution: 'dependency-path', target: base };
  const candidates = [base, ...['.js', '.mjs', '.cjs', '.ts', '.json', '/index.js'].map(ext => `${base}${ext}`)];
  const target = candidates.find(file => tracked.has(file));
  return target ? { resolution: javascript.test(target) ? 'source' : 'resource', target } : { resolution: 'missing' };
}

function workerUrls(node) {
  if (!node) return [];
  if (ts.isConditionalExpression(node)) {
    return [...workerUrls(node.whenTrue), ...workerUrls(node.whenFalse)];
  }
  if (ts.isNewExpression(node) && node.expression.getText() === 'URL') {
    return [node.arguments?.[0]];
  }
  return [node];
}

function lineKinds(source, content, lines, lineCount) {
  const comments = new Map();
  const shebang = /^#![^\r\n]*/.exec(content);
  if (shebang) comments.set(0, shebang[0].length);
  function collect(node) {
    if (ts.isJSDoc(node)) return;
    const children = node.getChildren(source);
    if (children.length) {
      for (const child of children) collect(child);
      return;
    }
    for (const range of ts.getLeadingCommentRanges(content, node.getFullStart()) || []) comments.set(range.pos, range.end);
    for (const range of ts.getTrailingCommentRanges(content, node.end) || []) comments.set(range.pos, range.end);
  }
  collect(source);
  const onlyComment = new Set();
  const pieces = new Map();
  for (const [pos, end] of comments) {
    const first = source.getLineAndCharacterOfPosition(pos);
    const last = source.getLineAndCharacterOfPosition(end);
    for (let line = first.line; line <= last.line && line < lineCount; line++) {
      const start = line === first.line ? first.character : 0;
      const finish = line === last.line ? last.character : lines[line].length;
      if (finish <= start) continue;
      if (!pieces.has(line)) pieces.set(line, []);
      pieces.get(line).push([start, finish]);
    }
  }
  for (const [line, ranges] of pieces) {
    let cursor = 0;
    let outside = '';
    for (const [start, end] of ranges.sort((a, b) => a[0] - b[0])) {
      if (start > cursor) outside += lines[line].slice(cursor, start);
      cursor = Math.max(cursor, end);
    }
    if (!(outside + lines[line].slice(cursor)).trim()) onlyComment.add(line);
  }
  return lines.slice(0, lineCount).map((text, line) => !text.trim() ? 'blank' : onlyComment.has(line) ? 'comment' : 'code');
}

function functionName(node, source) {
  const name = node.name || node.parent?.name;
  if (name) return name.getText(source);
  if (ts.isConstructorDeclaration(node)) return 'constructor';
  if (node.parent && ts.isExportAssignment(node.parent)) return 'default';
  return '(anonymous)';
}

function expressionFunction(node, functions) {
  while (node && ts.isParenthesizedExpression(node)) node = node.expression;
  if (node && (ts.isArrowFunction(node) || ts.isFunctionExpression(node))) return node;
  if (node && ts.isIdentifier(node)) return functions?.get(node.text);
  return undefined;
}

function countFunctionExports(source, absoluteLine) {
  const result = [];
  const locals = new Map();
  const add = (name, node, syntax, origin) => {
    if (node?.body) result.push({ name, syntax, line: absoluteLine(origin), functionLine: absoluteLine(node) });
  };
  const exported = node => ts.getModifiers(node)?.some(token => token.kind === ts.SyntaxKind.ExportKeyword);
  for (const statement of source.statements) {
    if (ts.isFunctionDeclaration(statement) && statement.name && statement.body) locals.set(statement.name.text, statement);
    if (ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        if (!ts.isIdentifier(declaration.name)) continue;
        const fn = expressionFunction(declaration.initializer);
        if (fn) locals.set(declaration.name.text, fn);
      }
    }
  }
  for (const statement of source.statements) {
    if (ts.isFunctionDeclaration(statement) && exported(statement)) {
      const isDefault = ts.getModifiers(statement).some(token => token.kind === ts.SyntaxKind.DefaultKeyword);
      add(isDefault ? 'default' : statement.name?.text, statement, 'esm', statement);
    }
    if (ts.isVariableStatement(statement) && exported(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        add(declaration.name.getText(source), expressionFunction(declaration.initializer, locals), 'esm', declaration);
      }
    }
    if (ts.isExportDeclaration(statement) && !statement.moduleSpecifier && statement.exportClause && ts.isNamedExports(statement.exportClause)) {
      for (const entry of statement.exportClause.elements) {
        add(entry.name.text, locals.get((entry.propertyName || entry.name).text), 'esm', entry);
      }
    }
    if (ts.isExportAssignment(statement)) add('default', expressionFunction(statement.expression, locals), 'esm', statement);
    const assignment = ts.isExpressionStatement(statement) && statement.expression;
    if (!assignment || !ts.isBinaryExpression(assignment) || assignment.operatorToken.kind !== ts.SyntaxKind.EqualsToken) continue;
    const lhs = assignment.left.getText(source);
    const cjs = /^(?:module\.exports|exports)(?:\.(\w+)|\[['"]([^'"]+)['"]\])$/.exec(lhs);
    if (cjs) add(cjs[1] || cjs[2], expressionFunction(assignment.right, locals), 'commonjs', statement);
    if (lhs !== 'module.exports') continue;
    if (!ts.isObjectLiteralExpression(assignment.right)) {
      add('module.exports', expressionFunction(assignment.right, locals), 'commonjs', statement);
      continue;
    }
    for (const property of assignment.right.properties) {
      if (ts.isMethodDeclaration(property)) add(property.name.getText(source), property, 'commonjs', property);
      if (ts.isPropertyAssignment(property)) add(property.name.getText(source), expressionFunction(property.initializer, locals), 'commonjs', property);
      if (ts.isShorthandPropertyAssignment(property)) add(property.name.text, locals.get(property.name.text), 'commonjs', property);
    }
  }
  return result;
}

function scan(file, content = read(file), startLine = 1) {
  const lines = content.split(/\r?\n/);
  const summary = {
    file, layer: layer(file), bytes: Buffer.byteLength(content),
    lines: lines.length - Number(lines.at(-1) === ''),
    nonblank: lines.filter(line => line.trim()).length,
    codeLines: 0, commentLines: 0, blankLines: 0,
    esExports: 0, cjsExportAssignments: 0, exportedFunctions: 0, functionExports: [],
    classes: 0, functions: 0, decisions: 0, functionMetrics: [], references: [],
  };
  // These bulk object literal scripts are delivered as classic globals or packed data blobs.
  if (generated.has(file)) {
    summary.codeLines = summary.nonblank;
    summary.blankLines = summary.lines - summary.nonblank;
    return summary;
  }
  const source = ts.createSourceFile(file, content, ts.ScriptTarget.Latest, true,
    file.endsWith('.html') ? ts.ScriptKind.JS : undefined);
  for (const diagnostic of source.parseDiagnostics) {
    violations.push({ file, line: startLine + source.getLineAndCharacterOfPosition(diagnostic.start).line,
      message: ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n') });
  }
  const isDecision = node => ts.isIfStatement(node) || ts.isConditionalExpression(node) || ts.isIterationStatement(node, false)
    || ts.isCaseClause(node) || ts.isCatchClause(node)
    || (ts.isBinaryExpression(node) && [ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.BarBarToken,
      ts.SyntaxKind.QuestionQuestionToken].includes(node.operatorToken.kind));
  const absoluteLine = node => startLine + source.getLineAndCharacterOfPosition(node.getStart(source)).line;
  const kinds = lineKinds(source, content, lines, summary.lines);
  const codeCounts = [0];
  for (const kind of kinds) {
    summary[`${kind}Lines`]++;
    codeCounts.push(summary.codeLines);
  }
  summary.functionExports = countFunctionExports(source, absoluteLine);
  summary.exportedFunctions = summary.functionExports.length;

  function reference(kind, specifier, origin) {
    const literal = specifier && ts.isStringLiteralLike(specifier);
    const location = source.getLineAndCharacterOfPosition(origin.getStart(source));
    summary.references.push({
      kind, specifier: literal ? specifier.text : (specifier?.getText(source) || null), line: startLine + location.line,
      ...(literal ? resolve(file, specifier.text) : { resolution: 'computed' }),
    });
  }

  function visit(node, owner) {
    if (ts.isImportDeclaration(node)) reference('import', node.moduleSpecifier, node);
    if (ts.isExportDeclaration(node)) {
      if (node.moduleSpecifier) reference('re-export', node.moduleSpecifier, node);
      summary.esExports += node.exportClause && ts.isNamedExports(node.exportClause) ? node.exportClause.elements.length : 1;
    }
    if (ts.isExportAssignment(node)) summary.esExports++;
    if (ts.canHaveModifiers(node) && ts.getModifiers(node)?.some(token => token.kind === ts.SyntaxKind.ExportKeyword)) {
      summary.esExports += ts.isVariableStatement(node) ? node.declarationList.declarations.length : 1;
    }
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken
      && /^(?:module\.exports(?:\.|\[|$)|exports(?:\.|\[))/.test(node.left.getText(source))) summary.cjsExportAssignments++;
    if (ts.isCallExpression(node)) {
      if (node.expression.kind === ts.SyntaxKind.ImportKeyword) reference('dynamic', node.arguments[0], node);
      if (ts.isIdentifier(node.expression) && ['require', 'importScripts'].includes(node.expression.text)) {
        for (const arg of node.arguments) reference(node.expression.text, arg, node);
      }
    }
    if (ts.isNewExpression(node) && ['Worker', 'SharedWorker'].includes(node.expression.getText(source))) {
      for (const arg of workerUrls(node.arguments?.[0])) reference('worker', arg, node);
    }
    if (ts.isClassDeclaration(node) || ts.isClassExpression(node)) summary.classes++;
    if (ts.isFunctionLike(node) && node.body) {
      summary.functions++;
      const line = absoluteLine(node);
      const endLine = startLine + source.getLineAndCharacterOfPosition(node.end - 1).line;
      owner = {
        name: functionName(node, source), kind: ts.SyntaxKind[node.kind], line, endLine,
        spanLines: endLine - line + 1, codeLines: codeCounts[endLine - startLine + 1] - codeCounts[line - startLine],
        complexity: 1,
      };
      summary.functionMetrics.push(owner);
    }
    if (isDecision(node)) {
      summary.decisions++;
      if (owner) owner.complexity++;
    }
    ts.forEachChild(node, child => visit(child, owner));
  }
  visit(source);
  return summary;
}

function getAttribute(tag, attribute) {
  const value = new RegExp(`(?:^|\\s)${attribute}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag);
  return value && (value[1] ?? value[2] ?? value[3]);
}

const scripts = [];
for (const file of repoFiles.filter(file => file.endsWith('.html'))) {
  const content = read(file);
  for (const match of content.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    const [, attributes, body] = match;
    const type = getAttribute(attributes, 'type') || 'classic';
    const source = getAttribute(attributes, 'src');
    const reference = source ? resolve(file, /^(?:[\w+.-]+:|\/|\.)/.test(source) ? source : `./${source}`) : {};
    const entry = { file, type, src: source, ...reference, inlineBytes: source ? 0 : Buffer.byteLength(body) };
    if (!source && ['module', 'classic', 'text/javascript', 'application/javascript'].includes(type)) {
      const startLine = content.slice(0, match.index + attributes.length + '<script>'.length).split('\n').length;
      const { file: filename, layer: area, ...metrics } = scan(file, body, startLine);
      entry.inline = { startLine, ...metrics };
    }
    scripts.push(entry);
  }
}

const records = files.map(file => scan(file));
const byFile = new Map(records.map(record => [record.file, record]));
const eagerKinds = new Set(['import', 're-export', 'require', 'importScripts']);

function adjacency(accept) {
  return new Map(records.map(({ file, references }) => [file, new Set(references
    .filter(edge => accept(edge) && byFile.has(edge.target)).map(edge => edge.target))]));
}

function reverse(graph) {
  const reversed = new Map([...graph.keys()].map(file => [file, new Set()]));
  for (const [file, targets] of graph) {
    for (const target of targets) reversed.get(target).add(file);
  }
  return reversed;
}

function reachable(graph, entrypoints) {
  const seen = new Set();
  const pending = entrypoints.slice();
  while (pending.length) {
    const file = pending.pop();
    if (seen.has(file) || !graph.has(file)) continue;
    seen.add(file);
    pending.push(...graph.get(file));
  }
  return seen;
}

// Tarjan SCC. Report a component only when there is a path back to a member.
function cycles(graph) {
  const index = new Map(), low = new Map(), active = new Set();
  const stack = [], components = [];
  function connect(file) {
    index.set(file, index.size);
    low.set(file, index.get(file));
    stack.push(file);
    active.add(file);
    for (const target of graph.get(file)) {
      if (!index.has(target)) {
        connect(target);
        low.set(file, Math.min(low.get(file), low.get(target)));
      } else if (active.has(target)) low.set(file, Math.min(low.get(file), index.get(target)));
    }
    if (low.get(file) !== index.get(file)) return;
    const component = [];
    let node;
    do {
      node = stack.pop();
      active.delete(node);
      component.push(node);
    } while (node !== file);
    if (component.length > 1 || graph.get(file).has(file)) components.push(component.sort());
  }
  for (const file of graph.keys()) if (!index.has(file)) connect(file);
  return components.sort((a, b) => b.length - a.length || a[0].localeCompare(b[0], 'en'));
}

const eager = adjacency(edge => eagerKinds.has(edge.kind));
const dynamic = adjacency(edge => edge.kind !== 'worker');
const runtime = adjacency(() => true);
const inbound = reverse(runtime);
const indexScripts = scripts.filter(entry => entry.file === 'index.html' && entry.resolution === 'source').map(entry => entry.target);
const inlineLinks = scripts.filter(entry => entry.file === 'index.html').flatMap(entry => entry.inline?.references || []);
const initialGame = reachable(eager, indexScripts.concat(inlineLinks.filter(edge => eagerKinds.has(edge.kind)).map(edge => edge.target)));
const possibleGame = reachable(runtime, indexScripts.concat(inlineLinks.map(edge => edge.target)));
for (const record of records) {
  record.inbound = [...inbound.get(record.file)].sort();
  record.eagerOutbound = [...eager.get(record.file)].sort();
  record.gameReachability = initialGame.has(record.file) ? 'eager' : possibleGame.has(record.file) ? 'conditional' : 'outside';
}

const functionRows = records.concat(scripts.filter(script => script.inline).map(({ file, inline }) => ({ file, ...inline })))
  .flatMap(({ file, functionMetrics }) => functionMetrics.map(fn => ({ file, ...fn })));
function ranking(rows, metric) {
  return rows.slice().sort((a, b) => b[metric] - a[metric] || a.file.localeCompare(b.file, 'en') || a.line - b.line).slice(0, 20);
}

const report = {
  parser: `TypeScript ${ts.version}`,
  scope: 'Working tree JS/TS backed by Git tracked or unignored files. Build output and node_modules are excluded.',
  fileCount: records.length,
  scripts,
  violations,
  eagerCycles: cycles(eager),
  potentialCycles: cycles(dynamic),
  workerLinks: records.flatMap(({ file, references }) => references.filter(edge => edge.kind === 'worker').map(edge => ({ file, ...edge }))),
  functionRankings: { longest: ranking(functionRows, 'spanLines'), complexity: ranking(functionRows, 'complexity') },
  modules: records,
};
const output = JSON.stringify(report, null, 2) + '\n';
const destination = process.argv[2];
if (destination) fs.writeFileSync(path.resolve(destination), output, 'utf8');
else process.stdout.write(output);
if (violations.length) process.exitCode = 1;
