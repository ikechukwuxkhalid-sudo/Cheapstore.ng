const fs = require('fs');
const path = require('path');
const { promisify } = require('util');

const writeFile = promisify(fs.writeFile);
const readFile = promisify(fs.readFile);
const mkdir = promisify(fs.mkdir);
const access = promisify(fs.access);
const rename = promisify(fs.rename);

// Configurable data path for Render Disk persistence
// Use DATA_PATH (Render Disk) if it is writable, otherwise fall back to ./data
function resolveDataPath() {
  const local = path.join(__dirname, 'data');
  const wanted = process.env.DATA_PATH;
  if (!wanted) return local;
  try {
    fs.mkdirSync(wanted, { recursive: true });
    fs.accessSync(wanted, fs.constants.W_OK);
    return wanted;
  } catch (err) {
    console.warn(`WARNING: DATA_PATH "${wanted}" is not writable (${err.code}). Falling back to ${local}. Data will NOT persist across deploys unless a Render Disk is attached.`);
    return local;
  }
}
const DATA_PATH = resolveDataPath();

const LOCKS = new Map();

/**
 * Ensure data directory exists
 */
async function ensureDataDir() {
  try {
    await access(DATA_PATH);
  } catch {
    await mkdir(DATA_PATH, { recursive: true });
  }
}

/**
 * Get full path for a JSON file
 */
function getFilePath(filename) {
  return path.join(DATA_PATH, filename);
}

/**
 * Simple mutex lock per file to prevent concurrent writes
 */
async function withLock(filename, fn) {
  const key = filename;
  while (LOCKS.get(key)) {
    await new Promise(r => setTimeout(r, 10));
  }
  LOCKS.set(key, true);
  try {
    return await fn();
  } finally {
    LOCKS.delete(key);
  }
}

/**
 * Read JSON file safely. Returns defaultValue if missing or invalid.
 */
async function readJson(filename, defaultValue = []) {
  await ensureDataDir();
  const filePath = getFilePath(filename);
  return withLock(filename, async () => {
    try {
      const data = await readFile(filePath, 'utf8');
      if (!data || data.trim() === '') return defaultValue;
      return JSON.parse(data);
    } catch (err) {
      if (err.code === 'ENOENT') return defaultValue;
      console.error(`Error reading ${filename}:`, err.message);
      return defaultValue;
    }
  });
}

/**
 * Atomic write: write to temp file then rename
 */
async function writeJson(filename, data) {
  await ensureDataDir();
  const filePath = getFilePath(filename);
  const tempPath = filePath + '.tmp.' + process.pid + '.' + Date.now();
  return withLock(filename, async () => {
    try {
      const json = JSON.stringify(data, null, 2);
      await writeFile(tempPath, json, 'utf8');
      await rename(tempPath, filePath);
      return true;
    } catch (err) {
      console.error(`Error writing ${filename}:`, err.message);
      try { fs.unlinkSync(tempPath); } catch (_) {}
      throw err;
    }
  });
}

/**
 * Update helper: read-modify-write under lock
 */
async function updateJson(filename, updater, defaultValue = []) {
  await ensureDataDir();
  const filePath = getFilePath(filename);
  return withLock(filename, async () => {
    let data = defaultValue;
    try {
      const raw = await readFile(filePath, 'utf8');
      if (raw && raw.trim()) data = JSON.parse(raw);
    } catch (err) {
      if (err.code !== 'ENOENT') console.error(`Error reading ${filename}:`, err.message);
    }
    const result = await updater(data);
    const newData = result !== undefined ? result : data;
    const tempPath = filePath + '.tmp.' + process.pid + '.' + Date.now();
    try {
      await writeFile(tempPath, JSON.stringify(newData, null, 2), 'utf8');
      await rename(tempPath, filePath);
    } catch (err) {
      try { fs.unlinkSync(tempPath); } catch (_) {}
      throw err;
    }
    return newData;
  });
}

module.exports = {
  DATA_PATH,
  readJson,
  writeJson,
  updateJson,
  ensureDataDir,
  getFilePath
};
