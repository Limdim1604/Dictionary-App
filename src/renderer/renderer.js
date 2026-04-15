/**
 * @file renderer.js
 * @description Main renderer entry point that orchestrates UI interactions,
 * connects the control panel to the Dictionary API, and drives the
 * TreeVisualizer and AnimationPipeline.
 *
 * This script:
 * 1. Initializes the TreeVisualizer and AnimationPipeline on DOM load
 * 2. Loads the initial trie state from the main process
 * 3. Handles Add/Delete/Search button clicks
 * 4. Sends operations to the main process via window.api (preload bridge)
 * 5. Receives operation results (steps + tree states) and plays animations
 * 6. Updates the operation log and result display
 * 7. Manages speed control and reset functionality
 */

/**
 * Main application controller. Immediately invoked on DOM load.
 */
document.addEventListener('DOMContentLoaded', async () => {
  /* ─── Element References ─── */
  const inputWord = document.getElementById('input-word');
  const inputMeaning = document.getElementById('input-meaning');
  const btnAdd = document.getElementById('btn-add');
  const btnDelete = document.getElementById('btn-delete');
  const btnSearch = document.getElementById('btn-search');
  const btnReset = document.getElementById('btn-reset');
  const btnFit = document.getElementById('btn-fit');
  const resultSection = document.getElementById('result-section');
  const resultContent = document.getElementById('result-content');
  const operationLog = document.getElementById('operation-log');
  const wordCountEl = document.getElementById('word-count');
  const speedButtons = document.querySelectorAll('.speed-btn');

  /* ─── Initialize Visualizer and Animation Pipeline ─── */
  const visualizer = new TreeVisualizer('tree-svg-wrapper');
  const animationPipeline = new AnimationPipeline(visualizer, 1);

  /**
   * Updates the word count display.
   * @returns {Promise<void>}
   */
  async function updateWordCount() {
    try {
      const words = await window.api.getWords();
      wordCountEl.textContent = `Words: ${words.length}`;
    } catch (e) {
      wordCountEl.textContent = 'Words: —';
    }
  }

  /**
   * Appends a log entry to the operation log panel.
   * @param {string} text - The log message.
   * @param {string} [cssClass='log-info'] - CSS class for styling the entry.
   */
  function addLogEntry(text, cssClass = 'log-info') {
    const entry = document.createElement('div');
    entry.className = `log-entry ${cssClass}`;
    entry.textContent = `[${new Date().toLocaleTimeString()}] ${text}`;
    operationLog.prepend(entry);

    /* Limit log entries */
    while (operationLog.children.length > 100) {
      operationLog.removeChild(operationLog.lastChild);
    }
  }

  /**
   * Converts an operation step to a human-readable log message.
   * @param {Object} step - The operation step object.
   * @returns {{text: string, cssClass: string}} Log text and CSS class.
   */
  function stepToLog(step) {
    switch (step.type) {
      case 'visit':
        return { text: `→ Visiting node [${step.label}]`, cssClass: 'log-visit' };
      case 'compare':
        return { text: `  Comparing edge "${step.edgeLabel}" (prefix: "${step.prefix}")`, cssClass: 'log-visit' };
      case 'split':
        return { text: `✂ SPLIT: "${step.oldEdgeLabel}" → "${step.prefix}" + ["${step.existingSuffix}", "${step.newSuffix}"]`, cssClass: 'log-split' };
      case 'merge':
        return { text: `⊕ MERGE: "${step.oldEdge1}" + "${step.oldEdge2}" → "${step.newEdge}"`, cssClass: 'log-merge' };
      case 'create-leaf':
        return { text: `+ Created leaf "${step.edgeLabel}" → ${step.word}`, cssClass: 'log-create' };
      case 'remove':
        return { text: `- Removed node [${step.edgeLabel}]`, cssClass: 'log-delete' };
      case 'mark-word':
        return { text: `★ Marked "${step.word}" as dictionary word`, cssClass: 'log-create' };
      case 'delete-mark':
        return { text: `✕ Unmarked "${step.word}"`, cssClass: 'log-delete' };
      case 'found':
        return { text: `✓ FOUND: "${step.word}"`, cssClass: 'log-found' };
      case 'not-found':
        return { text: `✗ NOT FOUND: "${step.word}" (${step.reason})`, cssClass: 'log-not-found' };
      case 'complete':
        return { text: `✓ Operation complete`, cssClass: 'log-found' };
      default:
        return { text: `  ${step.type}`, cssClass: 'log-info' };
    }
  }

  /**
   * Displays a result in the result section.
   * @param {string} html - The HTML content for the result.
   * @param {boolean} success - Whether this is a success or error result.
   */
  function showResult(html, success) {
    resultSection.style.display = 'block';
    resultContent.className = 'result-box ' + (success ? 'success' : 'error');
    resultContent.innerHTML = html;
  }

  /**
   * Disables/enables all operation buttons.
   * @param {boolean} disabled - Whether to disable the buttons.
   */
  function setButtonsDisabled(disabled) {
    btnAdd.disabled = disabled;
    btnDelete.disabled = disabled;
    btnSearch.disabled = disabled;
    btnReset.disabled = disabled;
  }

  /* ─── Load Initial Tree ─── */
  try {
    const treeData = await window.api.getTree();
    visualizer.render(treeData, 0);
    setTimeout(() => visualizer.fitToView(), 200);
    await updateWordCount();
    addLogEntry('Dictionary loaded successfully.', 'log-found');
  } catch (err) {
    addLogEntry(`Error loading dictionary: ${err.message}`, 'log-not-found');
  }

  /* ═══════════════════════════════════════════
     EVENT HANDLERS
     ═══════════════════════════════════════════ */

  /**
   * ADD button handler.
   * Validates input, sends add request, and plays insertion animation.
   */
  btnAdd.addEventListener('click', async () => {
    const word = inputWord.value.trim();
    const meaning = inputMeaning.value.trim();

    if (!word) { inputWord.focus(); return; }
    if (!meaning) { inputMeaning.focus(); return; }

    setButtonsDisabled(true);
    addLogEntry(`── ADD "${word}" ──`, 'log-info');

    try {
      const result = await window.api.addWord(word, meaning);

      /* Play animation */
      await animationPipeline.playInsertDelete(
        result.steps, result.treeBefore, result.treeAfter,
        (step) => {
          const log = stepToLog(step);
          addLogEntry(log.text, log.cssClass);
        }
      );

      showResult(
        result.success
          ? `<div class="result-word">${word}</div><div class="result-meaning">Successfully added to dictionary.</div>`
          : `<div class="result-meaning">${result.message}</div>`,
        result.success
      );
      await updateWordCount();

      if (result.success) {
        inputWord.value = '';
        inputMeaning.value = '';
      }
    } catch (err) {
      addLogEntry(`Error: ${err.message}`, 'log-not-found');
      showResult(`<div class="result-meaning">Error: ${err.message}</div>`, false);
    }

    setButtonsDisabled(false);
    inputWord.focus();
  });

  /**
   * DELETE button handler.
   * Validates input, sends delete request, and plays deletion animation.
   */
  btnDelete.addEventListener('click', async () => {
    const word = inputWord.value.trim();
    if (!word) { inputWord.focus(); return; }

    setButtonsDisabled(true);
    addLogEntry(`── DELETE "${word}" ──`, 'log-info');

    try {
      const result = await window.api.deleteWord(word);

      await animationPipeline.playInsertDelete(
        result.steps, result.treeBefore, result.treeAfter,
        (step) => {
          const log = stepToLog(step);
          addLogEntry(log.text, log.cssClass);
        }
      );

      showResult(
        `<div class="result-word">${word}</div><div class="result-meaning">${result.message}</div>`,
        result.success
      );
      await updateWordCount();

    } catch (err) {
      addLogEntry(`Error: ${err.message}`, 'log-not-found');
      showResult(`<div class="result-meaning">Error: ${err.message}</div>`, false);
    }

    setButtonsDisabled(false);
    inputWord.focus();
  });

  /**
   * SEARCH button handler.
   * Validates input, sends search request, and plays traversal animation.
   */
  btnSearch.addEventListener('click', async () => {
    const word = inputWord.value.trim();
    if (!word) { inputWord.focus(); return; }

    setButtonsDisabled(true);
    addLogEntry(`── SEARCH "${word}" ──`, 'log-info');

    try {
      const result = await window.api.searchWord(word);

      await animationPipeline.playSearch(
        result.steps, result.treeData,
        (step) => {
          const log = stepToLog(step);
          addLogEntry(log.text, log.cssClass);
        }
      );

      if (result.found) {
        showResult(
          `<div class="result-word">${result.word}</div><div class="result-meaning">${result.meaning}</div>`,
          true
        );
      } else {
        showResult(
          `<div class="result-word">${word}</div><div class="result-meaning">Not found in dictionary.</div>`,
          false
        );
      }

    } catch (err) {
      addLogEntry(`Error: ${err.message}`, 'log-not-found');
      showResult(`<div class="result-meaning">Error: ${err.message}</div>`, false);
    }

    setButtonsDisabled(false);
    inputWord.focus();
  });

  /**
   * RESET button handler.
   * Resets the dictionary to its default state and re-renders the tree.
   */
  btnReset.addEventListener('click', async () => {
    if (!confirm('Reset dictionary to default? All custom words will be lost.')) return;

    setButtonsDisabled(true);
    addLogEntry('── RESET DICTIONARY ──', 'log-info');

    try {
      const treeData = await window.api.resetDictionary();
      visualizer.clearHighlights();
      visualizer.render(treeData, 600);
      setTimeout(() => visualizer.fitToView(), 700);
      await updateWordCount();
      addLogEntry('Dictionary reset to default.', 'log-found');
      resultSection.style.display = 'none';
    } catch (err) {
      addLogEntry(`Error: ${err.message}`, 'log-not-found');
    }

    setButtonsDisabled(false);
  });

  /**
   * FIT TO VIEW button handler.
   * Re-centers and fits the tree within the viewport.
   */
  btnFit.addEventListener('click', () => {
    visualizer.fitToView();
  });

  /**
   * SPEED CONTROL handlers.
   * Updates the animation speed and toggles the active button style.
   */
  speedButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      speedButtons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const speed = parseFloat(btn.dataset.speed);
      animationPipeline.setSpeed(speed);
      addLogEntry(`Animation speed set to ${speed}×`, 'log-info');
    });
  });

  /**
   * KEYBOARD shortcut: Enter key triggers Search if word input is focused.
   */
  inputWord.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (inputMeaning.value.trim()) {
        btnAdd.click();
      } else {
        btnSearch.click();
      }
    }
  });

  /**
   * KEYBOARD shortcut: Ctrl+Enter in meaning field triggers Add.
   */
  inputMeaning.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.ctrlKey) {
      e.preventDefault();
      btnAdd.click();
    }
  });
});
