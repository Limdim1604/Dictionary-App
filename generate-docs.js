/**
 * @file generate-docs.js
 * @description Script that reads all JavaScript source files, extracts JSDoc-style
 * docstrings (/** ... *​/ blocks), and outputs them into a single docstring.txt file.
 *
 * Usage: node generate-docs.js
 *
 * How it works:
 * 1. Recursively scans src/ directory for all .js files
 * 2. For each file, uses regex to find all /** ... *​/ comment blocks
 * 3. Captures the line number and content of each docstring
 * 4. Groups results by file and writes to docstring.txt with headers
 *
 * Output format:
 *   ══════════════════════════════════
 *   File: src/core/radix-trie.js
 *   ══════════════════════════════════
 *   [Line 1] /** @file radix-trie.js ... *​/
 *   [Line 42] /** Creates a new ... *​/
 *   ...
 */

const fs = require('fs');
const path = require('path');

/**
 * Recursively collects all .js file paths within a directory.
 * @param {string} dirPath - The directory to scan.
 * @param {Array<string>} [fileList=[]] - Accumulator for discovered file paths.
 * @returns {Array<string>} Array of absolute file paths to .js files.
 */
function collectJsFiles(dirPath, fileList = []) {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      /* Skip node_modules and hidden directories */
      if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
      collectJsFiles(fullPath, fileList);
    } else if (entry.isFile() && entry.name.endsWith('.js')) {
      fileList.push(fullPath);
    }
  }
  return fileList;
}

/**
 * Extracts all JSDoc-style comment blocks from a file's content.
 * Matches patterns starting with /** and ending with *​/.
 *
 * @param {string} content - The full file content as a string.
 * @returns {Array<{line: number, text: string}>} Array of docstrings with line numbers.
 */
function extractDocstrings(content) {
  const docstrings = [];
  const lines = content.split('\n');
  let inDocstring = false;
  let currentDocstring = [];
  let startLine = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!inDocstring && trimmed.startsWith('/**')) {
      inDocstring = true;
      currentDocstring = [line];
      startLine = i + 1; // 1-indexed
      /* Check if single-line docstring */
      if (trimmed.endsWith('*/')) {
        inDocstring = false;
        docstrings.push({
          line: startLine,
          text: currentDocstring.join('\n')
        });
        currentDocstring = [];
      }
    } else if (inDocstring) {
      currentDocstring.push(line);
      if (trimmed.endsWith('*/') || trimmed === '*/') {
        inDocstring = false;
        docstrings.push({
          line: startLine,
          text: currentDocstring.join('\n')
        });
        currentDocstring = [];
      }
    }
  }

  return docstrings;
}

/**
 * Main function: scans source files, extracts docstrings, and writes docstring.txt.
 */
function main() {
  const srcDir = path.join(__dirname, 'src');
  const outputFile = path.join(__dirname, 'docstring.txt');

  /* Also include generate-docs.js itself and forge.config.js */
  const extraFiles = [
    path.join(__dirname, 'generate-docs.js'),
    path.join(__dirname, 'forge.config.js')
  ].filter(f => fs.existsSync(f));

  const jsFiles = [...collectJsFiles(srcDir), ...extraFiles];
  jsFiles.sort();

  let output = '';
  output += '═'.repeat(60) + '\n';
  output += '  RADIX-TRIE DICTIONARY — EXTRACTED DOCSTRINGS\n';
  output += '  Generated: ' + new Date().toISOString() + '\n';
  output += '═'.repeat(60) + '\n\n';

  let totalDocstrings = 0;

  for (const filePath of jsFiles) {
    const relativePath = path.relative(__dirname, filePath);
    const content = fs.readFileSync(filePath, 'utf-8');
    const docstrings = extractDocstrings(content);

    if (docstrings.length === 0) continue;

    totalDocstrings += docstrings.length;

    output += '─'.repeat(60) + '\n';
    output += `  File: ${relativePath.replace(/\\/g, '/')}\n`;
    output += `  Docstrings found: ${docstrings.length}\n`;
    output += '─'.repeat(60) + '\n\n';

    for (const ds of docstrings) {
      output += `[Line ${ds.line}]\n`;
      output += ds.text + '\n\n';
    }

    output += '\n';
  }

  output += '═'.repeat(60) + '\n';
  output += `  Total files scanned: ${jsFiles.length}\n`;
  output += `  Total docstrings extracted: ${totalDocstrings}\n`;
  output += '═'.repeat(60) + '\n';

  fs.writeFileSync(outputFile, output, 'utf-8');
  console.log(`✓ Docstrings extracted to: ${outputFile}`);
  console.log(`  Files scanned: ${jsFiles.length}`);
  console.log(`  Docstrings found: ${totalDocstrings}`);
}

main();
