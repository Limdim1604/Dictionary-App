/**
 * @file main.js
 * @description Electron Main Process entry point for the Radix-Trie Dictionary app.
 *
 * Responsibilities:
 * - Creates and manages the main BrowserWindow with a dark-themed frame.
 * - Registers IPC (Inter-Process Communication) handlers so the renderer
 *   can perform dictionary operations (add, delete, search) securely.
 * - Loads the dictionary data on startup from a JSON file.
 * - Ensures proper application lifecycle management (single window, quit on close).
 *
 * Security: contextIsolation is enabled and nodeIntegration is disabled.
 * The renderer communicates with this process only through the preload bridge.
 */

const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const { Dictionary } = require('./core/dictionary');

/**
 * Path to the dictionary data file.
 * Uses the app's user data directory for persistence across sessions.
 * On first run, copies the bundled default dictionary if none exists.
 * @type {string}
 */
let userDataPath;

/**
 * The Dictionary instance managing words and the RadixTrie index.
 * @type {Dictionary}
 */
let dictionary;

/**
 * The main application window.
 * @type {BrowserWindow}
 */
let mainWindow;

/**
 * Initializes the dictionary, copying default data if no user data exists.
 * @returns {void}
 */
function initDictionary() {
  userDataPath = path.join(app.getPath('userData'), 'dictionary.json');
  const defaultDataPath = path.join(__dirname, '..', 'data', 'dictionary.json');

  /* Copy bundled default dictionary on first launch */
  if (!fs.existsSync(userDataPath) && fs.existsSync(defaultDataPath)) {
    const dir = path.dirname(userDataPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.copyFileSync(defaultDataPath, userDataPath);
  }

  dictionary = new Dictionary(userDataPath);
  dictionary.load();
}

/**
 * Creates the main application window with dark theme and security settings.
 * Loads the renderer HTML file and configures window properties.
 * @returns {void}
 */
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    backgroundColor: '#0a0e17',
    title: 'Radix-Trie Dictionary',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

/**
 * Registers all IPC handlers for communication between the renderer
 * and the main process. Each handler delegates to the Dictionary instance.
 *
 * Channels:
 * - 'dict:add'       — Adds a word with its meaning
 * - 'dict:delete'    — Deletes a word
 * - 'dict:search'    — Searches for a word
 * - 'dict:getTree'   — Returns the current trie structure
 * - 'dict:getWords'  — Returns all stored words
 * - 'dict:reset'     — Resets to default dictionary
 *
 * @returns {void}
 */
function registerIpcHandlers() {
  ipcMain.handle('dict:add', async (_event, word, meaning) => {
    return dictionary.addWord(word, meaning);
  });

  ipcMain.handle('dict:delete', async (_event, word) => {
    return dictionary.deleteWord(word);
  });

  ipcMain.handle('dict:search', async (_event, word) => {
    return dictionary.searchWord(word);
  });

  ipcMain.handle('dict:getTree', async () => {
    return dictionary.getTree();
  });

  ipcMain.handle('dict:getWords', async () => {
    return dictionary.getAllWords();
  });

  ipcMain.handle('dict:reset', async () => {
    const defaultDataPath = path.join(__dirname, '..', 'data', 'dictionary.json');
    if (fs.existsSync(defaultDataPath)) {
      fs.copyFileSync(defaultDataPath, userDataPath);
    }
    dictionary = new Dictionary(userDataPath);
    dictionary.load();
    return dictionary.getTree();
  });
}

/* --- Application Lifecycle --- */

app.whenReady().then(() => {
  initDictionary();
  registerIpcHandlers();
  createWindow();
});

app.on('window-all-closed', () => {
  app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});
