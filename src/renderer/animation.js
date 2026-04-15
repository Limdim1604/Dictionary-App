/**
 * @file animation.js
 * @description Animation pipeline that replays Radix Trie operation steps
 * as visual animations on the tree visualization.
 *
 * The pipeline processes an array of "steps" returned by the RadixTrie operations
 * (insert, delete, search) and translates each step into visual effects:
 *
 * - visit:       Highlights a node in blue during traversal
 * - compare:     Briefly flashes a node in amber during edge comparison
 * - split:       Transitions to new tree state with amber highlights on split point
 * - merge:       Transitions to new tree state with amber highlights on merge point
 * - create-leaf: Transitions to new tree state, highlights new node in green
 * - remove:      Transitions to new tree state, highlights removed area in red
 * - found:       Pulses the found node in green
 * - not-found:   Flashes the last visited node in red
 * - mark-word:   Highlights newly marked word node in green
 * - delete-mark: Highlights unmarked node in red
 * - complete:    Operation finished
 *
 * Animation timing is controlled by a speed multiplier (0.5×–3×).
 * The pipeline supports cancellation for interrupting ongoing animations.
 */

/**
 * AnimationPipeline manages the sequential playback of operation steps
 * as visual animations on the TreeVisualizer.
 */
class AnimationPipeline {
  /**
   * Creates a new AnimationPipeline.
   * @param {TreeVisualizer} visualizer - The tree visualizer instance to animate.
   * @param {number} [speed=1] - Animation speed multiplier (higher = faster).
   */
  constructor(visualizer, speed = 1) {
    /** @type {TreeVisualizer} Reference to the tree visualizer */
    this.visualizer = visualizer;

    /** @type {number} Speed multiplier (0.5, 1, 2, 3) */
    this.speed = speed;

    /** @type {boolean} Whether an animation is currently playing */
    this._playing = false;

    /** @type {boolean} Whether the current animation has been cancelled */
    this._cancelled = false;

    /** @type {string|null} ID of the last visited node during animation */
    this._lastVisitedId = null;
  }

  /**
   * Sets the animation speed multiplier.
   * @param {number} speed - New speed (0.5, 1, 2, or 3).
   */
  setSpeed(speed) {
    this.speed = speed;
  }

  /**
   * Returns whether an animation is currently playing.
   * @returns {boolean} True if playing.
   */
  isPlaying() {
    return this._playing;
  }

  /**
   * Cancels the current animation if one is playing.
   * The animation will stop at the next step boundary.
   */
  cancel() {
    this._cancelled = true;
  }

  /**
   * Returns a promise that resolves after the specified duration,
   * adjusted by the current speed multiplier.
   *
   * @param {number} ms - Base duration in milliseconds.
   * @returns {Promise<void>} Resolves after the adjusted delay.
   * @private
   */
  _delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms / this.speed));
  }

  /**
   * Plays the full animation sequence for an Add or Delete operation.
   *
   * Workflow:
   * 1. Render the "before" tree state
   * 2. Play traversal steps (visit, compare) with blue highlights
   * 3. On structural change (split/merge/create/remove), transition to "after" state
   * 4. Highlight the result (success/failure)
   * 5. Clear all highlights after completion
   *
   * @param {Array<Object>} steps - Array of operation steps from the RadixTrie.
   * @param {Object} treeBefore - Trie JSON before the operation.
   * @param {Object} treeAfter - Trie JSON after the operation.
   * @param {Function} [onStep] - Optional callback invoked for each step (for logging).
   * @returns {Promise<void>} Resolves when animation completes or is cancelled.
   */
  async playInsertDelete(steps, treeBefore, treeAfter, onStep) {
    if (this._playing) {
      this.cancel();
      await this._delay(100);
    }

    this._playing = true;
    this._cancelled = false;
    this._lastVisitedId = null;

    /* Phase 1: Render the "before" state */
    this.visualizer.clearHighlights();
    this.visualizer.render(treeBefore, 400);
    await this._delay(500);
    this.visualizer.fitToView();
    await this._delay(400);

    /* Hide ROOT node to avoid label overlap during traversal */
    this.visualizer.hideRootNode();

    let structuralChangeApplied = false;

    /* Phase 2: Play through each step */
    for (const step of steps) {
      if (this._cancelled) break;
      if (onStep) onStep(step);

      switch (step.type) {
        case 'visit':
          await this._animateVisit(step);
          break;

        case 'compare':
          await this._animateCompare(step);
          break;

        case 'split':
          if (!structuralChangeApplied) {
            await this._animateStructuralChange(treeAfter, step.intermediateId, 'amber');
            structuralChangeApplied = true;
          }
          break;

        case 'create-leaf':
          if (!structuralChangeApplied) {
            await this._animateStructuralChange(treeAfter, step.nodeId, 'green');
            structuralChangeApplied = true;
          } else {
            this.visualizer.highlightNode(step.nodeId, 'green');
            await this._delay(400);
          }
          break;

        case 'remove':
          if (!structuralChangeApplied) {
            this.visualizer.highlightNode(step.nodeId, 'red');
            await this._delay(400);
            await this._animateStructuralChange(treeAfter, null, null);
            structuralChangeApplied = true;
          }
          break;

        case 'merge':
          if (!structuralChangeApplied) {
            await this._animateStructuralChange(treeAfter, step.survivingNodeId, 'amber');
            structuralChangeApplied = true;
          } else {
            this.visualizer.highlightNode(step.survivingNodeId, 'amber');
            await this._delay(400);
          }
          break;

        case 'mark-word':
          if (!structuralChangeApplied) {
            this.visualizer.render(treeAfter, 500);
            structuralChangeApplied = true;
            await this._delay(600);
          }
          this.visualizer.highlightNode(step.nodeId, 'green');
          await this._delay(500);
          break;

        case 'delete-mark':
          this.visualizer.highlightNode(step.nodeId, 'red');
          await this._delay(500);
          break;

        case 'found':
          this.visualizer.highlightNode(step.nodeId, 'green');
          await this._delay(800);
          break;

        case 'not-found':
          if (this._lastVisitedId) {
            this.visualizer.highlightNode(this._lastVisitedId, 'red');
          }
          await this._delay(800);
          break;

        case 'complete':
          break;
      }
    }

    /* Phase 3: Ensure final state is shown */
    if (!structuralChangeApplied && treeAfter) {
      this.visualizer.render(treeAfter, 500);
      await this._delay(600);
    }

    this.visualizer.fitToView();
    await this._delay(800);
    this.visualizer.clearHighlights();

    /* Restore ROOT node visibility now that animation is complete */
    this.visualizer.showRootNode();

    this._playing = false;
  }

  /**
   * Plays the animation sequence for a Search operation.
   * Similar to insert/delete but without structural changes.
   *
   * @param {Array<Object>} steps - Array of search steps from the RadixTrie.
   * @param {Object} treeData - Current trie JSON (no before/after needed).
   * @param {Function} [onStep] - Optional callback invoked for each step.
   * @returns {Promise<void>} Resolves when animation completes.
   */
  async playSearch(steps, treeData, onStep) {
    if (this._playing) {
      this.cancel();
      await this._delay(100);
    }

    this._playing = true;
    this._cancelled = false;
    this._lastVisitedId = null;

    this.visualizer.clearHighlights();
    this.visualizer.render(treeData, 300);
    await this._delay(400);
    this.visualizer.fitToView();
    await this._delay(300);

    /* Hide ROOT node to avoid label overlap during traversal */
    this.visualizer.hideRootNode();

    for (const step of steps) {
      if (this._cancelled) break;
      if (onStep) onStep(step);

      switch (step.type) {
        case 'visit':
          await this._animateVisit(step);
          break;

        case 'compare':
          await this._animateCompare(step);
          break;

        case 'found':
          this.visualizer.highlightNode(step.nodeId, 'green');
          await this._delay(1000);
          break;

        case 'not-found':
          if (this._lastVisitedId) {
            this.visualizer.highlightNode(this._lastVisitedId, 'red');
          }
          await this._delay(1000);
          break;
      }
    }

    await this._delay(600);
    this.visualizer.clearHighlights();

    /* Restore ROOT node visibility now that animation is complete */
    this.visualizer.showRootNode();

    this._playing = false;
  }

  /**
   * Animates visiting a node: highlights it in blue and draws
   * the edge from the previously visited node.
   *
   * @param {Object} step - The visit step object { type, nodeId, label }.
   * @private
   */
  async _animateVisit(step) {
    if (this._lastVisitedId) {
      this.visualizer.highlightEdge(this._lastVisitedId, step.nodeId, 'blue');
    }
    this.visualizer.highlightNode(step.nodeId, 'blue');
    this._lastVisitedId = step.nodeId;
    await this._delay(450);
  }

  /**
   * Animates comparing an edge label: briefly highlights the target node in amber.
   *
   * @param {Object} step - The compare step object { type, nodeId, edgeLabel, prefix }.
   * @private
   */
  async _animateCompare(step) {
    this.visualizer.highlightNode(step.nodeId, 'amber');
    await this._delay(300);
    this.visualizer.highlightNode(step.nodeId, 'blue');
  }

  /**
   * Animates a structural change (split/merge/create/remove) by
   * transitioning to the new tree state and highlighting the affected node.
   *
   * @param {Object} treeAfter - The trie JSON after the structural change.
   * @param {string|null} highlightNodeId - Node to highlight after transition (if any).
   * @param {string|null} colorClass - Highlight color class ('amber', 'green', etc.).
   * @private
   */
  async _animateStructuralChange(treeAfter, highlightNodeId, colorClass) {
    this.visualizer.clearHighlights();
    this.visualizer.render(treeAfter, 700);
    await this._delay(800);
    this.visualizer.fitToView();
    await this._delay(300);

    if (highlightNodeId && colorClass) {
      this.visualizer.highlightNode(highlightNodeId, colorClass);
      await this._delay(500);
    }
  }
}
