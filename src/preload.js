/**
 * @file preload.js
 * @description Preload script that creates a secure bridge between the Electron
 * main process and the renderer process using contextBridge.
 *
 * This script exposes a limited, safe API to the renderer via `window.api`.
 * The renderer CANNOT access Node.js APIs directly; it can only call the
 * methods exposed here, which internally use ipcRenderer.invoke() to send
 * requests to the main process.
 *
 * Exposed API:
 * - addWord(word, meaning)  — Inserts a word into the dictionary
 * - deleteWord(word)        — Removes a word from the dictionary
 * - searchWord(word)        — Searches for a word's meaning
 * - getTree()               — Gets the current trie structure for visualization
 * - getWords()              — Gets all stored words
 * - resetDictionary()       — Resets to the default dictionary
 */

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  /**
   * Adds a word with its meaning to the dictionary.
   * @param {string} word - The English word to add.
   * @param {string} meaning - The definition of the word.
   * @returns {Promise<Object>} Result with treeBefore, treeAfter, steps, success, message.
   */
  addWord: (word, meaning) => ipcRenderer.invoke('dict:add', word, meaning),

  /**
   * Deletes a word from the dictionary.
   * @param {string} word - The word to delete.
   * @returns {Promise<Object>} Result with treeBefore, treeAfter, steps, success, message.
   */
  deleteWord: (word) => ipcRenderer.invoke('dict:delete', word),

  /**
   * Searches for a word in the dictionary.
   * @param {string} word - The word to search for.
   * @returns {Promise<Object>} Result with treeData, steps, found, word, meaning, message.
   */
  searchWord: (word) => ipcRenderer.invoke('dict:search', word),

  /**
   * Gets the current trie structure as hierarchical JSON.
   * @returns {Promise<Object>} The trie in JSON format for D3.js rendering.
   */
  getTree: () => ipcRenderer.invoke('dict:getTree'),

  /**
   * Gets all words stored in the dictionary.
   * @returns {Promise<Array<{word: string, meaning: string}>>} Sorted word-meaning pairs.
   */
  getWords: () => ipcRenderer.invoke('dict:getWords'),

  /**
   * Resets the dictionary to its default (bundled) state.
   * @returns {Promise<Object>} The trie JSON after reset.
   */
  resetDictionary: () => ipcRenderer.invoke('dict:reset')
});
