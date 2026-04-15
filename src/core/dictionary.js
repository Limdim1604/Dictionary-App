/**
 * @file dictionary.js
 * @description Dictionary store that maps English words to their meanings/definitions.
 *
 * This module serves as the persistence layer for the dictionary application.
 * It loads and saves dictionary data from/to a JSON file, and coordinates
 * with the RadixTrie index for efficient lookups.
 *
 * Data flow:
 *   dictionary.json → Dictionary.load() → in-memory Map + RadixTrie index
 *   User operation → Dictionary method → updates Map + RadixTrie → save to JSON
 */

const fs = require('fs');
const path = require('path');
const { RadixTrie } = require('./radix-trie');

/**
 * Manages the English dictionary data and its RadixTrie index.
 * Provides methods to add, delete, search words and persist changes to disk.
 */
class Dictionary {
  /**
   * Creates a new Dictionary instance.
   * @param {string} dataFilePath - Absolute path to the dictionary JSON file.
   */
  constructor(dataFilePath) {
    /** @type {string} Path to the persistent JSON file */
    this.dataFilePath = dataFilePath;

    /** @type {RadixTrie} The radix trie index for fast prefix-based lookups */
    this.trie = new RadixTrie();

    /** @type {Map<string, string>} In-memory map of lowercase word → meaning */
    this.words = new Map();
  }

  /**
   * Loads dictionary data from the JSON file and builds the trie index.
   * If the file doesn't exist, starts with an empty dictionary.
   *
   * The JSON file format is a simple object: { "word": "meaning", ... }
   *
   * @returns {void}
   */
  load() {
    try {
      if (fs.existsSync(this.dataFilePath)) {
        const raw = fs.readFileSync(this.dataFilePath, 'utf-8');
        const data = JSON.parse(raw);

        this.words.clear();
        this.trie = new RadixTrie();

        for (const [word, meaning] of Object.entries(data)) {
          const lower = word.toLowerCase().trim();
          this.words.set(lower, meaning);
          this.trie.insert(lower, meaning);
        }
      }
    } catch (err) {
      console.error('Failed to load dictionary:', err.message);
    }
  }

  /**
   * Saves the current dictionary data to the JSON file.
   * Converts the in-memory Map to a plain object and writes as formatted JSON.
   *
   * @returns {void}
   */
  save() {
    try {
      const data = {};
      for (const [word, meaning] of this.words.entries()) {
        data[word] = meaning;
      }
      const dir = path.dirname(this.dataFilePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(this.dataFilePath, JSON.stringify(data, null, 2), 'utf-8');
    } catch (err) {
      console.error('Failed to save dictionary:', err.message);
    }
  }

  /**
   * Adds a new word to the dictionary and updates the trie index.
   * Returns the trie state before and after the operation plus animation steps.
   *
   * @param {string} word - The word to add.
   * @param {string} meaning - The definition of the word.
   * @returns {Object} Operation result with { treeBefore, treeAfter, steps, success, message }.
   */
  addWord(word, meaning) {
    const lower = word.toLowerCase().trim();
    if (!lower) {
      return { treeBefore: null, treeAfter: null, steps: [], success: false, message: 'Word cannot be empty.' };
    }

    const treeBefore = this.trie.toJSON();
    const steps = this.trie.insert(lower, meaning);
    this.words.set(lower, meaning);
    const treeAfter = this.trie.toJSON();
    this.save();

    return {
      treeBefore,
      treeAfter,
      steps,
      success: true,
      message: `Added "${word}" successfully.`
    };
  }

  /**
   * Deletes a word from the dictionary and updates the trie index.
   * Returns the trie state before and after the operation plus animation steps.
   *
   * @param {string} word - The word to delete.
   * @returns {Object} Operation result with { treeBefore, treeAfter, steps, success, message }.
   */
  deleteWord(word) {
    const lower = word.toLowerCase().trim();
    if (!this.words.has(lower)) {
      const treeBefore = this.trie.toJSON();
      const searchResult = this.trie.search(lower);
      return {
        treeBefore,
        treeAfter: treeBefore,
        steps: searchResult.steps,
        success: false,
        message: `"${word}" not found in dictionary.`
      };
    }

    const treeBefore = this.trie.toJSON();
    const result = this.trie.delete(lower);
    if (result.success) {
      this.words.delete(lower);
      this.save();
    }
    const treeAfter = this.trie.toJSON();

    return {
      treeBefore,
      treeAfter,
      steps: result.steps,
      success: result.success,
      message: result.success ? `Deleted "${word}" successfully.` : `Failed to delete "${word}".`
    };
  }

  /**
   * Searches for a word in the dictionary using the trie index.
   * Returns the trie state and animation steps for the search traversal.
   *
   * @param {string} word - The word to search for.
   * @returns {Object} Search result with { treeData, steps, found, word, meaning, message }.
   */
  searchWord(word) {
    const lower = word.toLowerCase().trim();
    const treeData = this.trie.toJSON();
    const result = this.trie.search(lower);

    return {
      treeData,
      steps: result.steps,
      found: result.found,
      word: result.word || word,
      meaning: result.meaning,
      message: result.found
        ? `Found "${result.word}": ${result.meaning}`
        : `"${word}" not found in dictionary.`
    };
  }

  /**
   * Returns the current trie structure as JSON for visualization.
   * @returns {Object} Hierarchical JSON of the trie.
   */
  getTree() {
    return this.trie.toJSON();
  }

  /**
   * Returns all words in the dictionary, sorted alphabetically.
   * @returns {Array<{word: string, meaning: string}>} Sorted array of word-meaning pairs.
   */
  getAllWords() {
    return this.trie.getAllWords();
  }
}

module.exports = { Dictionary };
