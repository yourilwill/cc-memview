const fs = require('fs');
const path = require('path');
const os = require('os');
const readline = require('readline');

const PROJECTS_DIR = path.join(os.homedir(), '.claude', 'projects');

// Parses the "---\nkey: value\n---\nbody" frontmatter used by memory files.
// Only supports the flat + one-level-nested shape these files actually use
// (name, description, metadata.type), so a tiny hand parser is enough.
function parseFrontmatter(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) return { attrs: {}, body: raw };

  const [, head, body] = match;
  const attrs = {};
  let currentParent = null;

  for (const line of head.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const indented = /^\s+/.test(line);
    const kv = line.trim().match(/^([A-Za-z0-9_]+):\s*(.*)$/);
    if (!kv) continue;
    const [, key, value] = kv;

    if (indented && currentParent) {
      attrs[currentParent] = attrs[currentParent] || {};
      attrs[currentParent][key] = value.trim();
    } else if (value.trim() === '') {
      currentParent = key;
      attrs[key] = {};
    } else {
      currentParent = null;
      attrs[key] = value.trim();
    }
  }

  return { attrs, body: body.trim() };
}

// Scans the first few lines of a jsonl session file to recover the human
// readable cwd, since project dirs are stored under an encoded folder name.
// Not every line has cwd (e.g. leading "mode" lines), so we check several.
function readFirstLineCwd(jsonlPath, maxLines = 20) {
  return new Promise((resolve) => {
    let resolved = false;
    let count = 0;
    const rl = readline.createInterface({
      input: fs.createReadStream(jsonlPath, { encoding: 'utf8' }),
      crlfDelay: Infinity,
    });
    rl.on('line', (line) => {
      if (resolved) return;
      count += 1;
      try {
        const parsed = JSON.parse(line);
        if (parsed.cwd) {
          resolved = true;
          rl.close();
          resolve(parsed.cwd);
          return;
        }
      } catch {
        // ignore malformed lines
      }
      if (count >= maxLines) {
        resolved = true;
        rl.close();
        resolve(null);
      }
    });
    rl.on('close', () => {
      if (!resolved) resolve(null);
    });
    rl.on('error', () => {
      if (!resolved) resolve(null);
    });
  });
}

async function resolveProjectLabel(projectDir, encodedName) {
  let entries;
  try {
    entries = fs.readdirSync(projectDir);
  } catch {
    return encodedName;
  }
  const jsonl = entries.find((f) => f.endsWith('.jsonl'));
  if (!jsonl) return encodedName;
  const cwd = await readFirstLineCwd(path.join(projectDir, jsonl));
  return cwd || encodedName;
}

async function scanMemories() {
  let projectDirs;
  try {
    projectDirs = fs
      .readdirSync(PROJECTS_DIR, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name);
  } catch {
    return [];
  }

  const items = [];

  for (const encodedName of projectDirs) {
    const projectDir = path.join(PROJECTS_DIR, encodedName);
    const memoryDir = path.join(projectDir, 'memory');
    if (!fs.existsSync(memoryDir)) continue;

    const files = fs
      .readdirSync(memoryDir)
      .filter((f) => f.endsWith('.md') && f.toUpperCase() !== 'MEMORY.MD');
    if (files.length === 0) continue;

    const projectLabel = await resolveProjectLabel(projectDir, encodedName);

    for (const file of files) {
      const fullPath = path.join(memoryDir, file);
      const raw = fs.readFileSync(fullPath, 'utf8');
      const { attrs, body } = parseFrontmatter(raw);
      const stat = fs.statSync(fullPath);

      items.push({
        id: `${encodedName}/${file}`,
        project: { encoded: encodedName, label: projectLabel },
        file,
        name: attrs.name || file.replace(/\.md$/, ''),
        description: attrs.description || '',
        type: (attrs.metadata && attrs.metadata.type) || 'unknown',
        body,
        mtime: stat.mtimeMs,
      });
    }
  }

  items.sort((a, b) => b.mtime - a.mtime);
  return items;
}

module.exports = { scanMemories, PROJECTS_DIR };
