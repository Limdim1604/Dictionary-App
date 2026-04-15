/**
 * @file radix-trie.js
 * @description Implementation of a Radix Trie (compressed trie / Patricia trie)
 * data structure used as an index for an English dictionary.
 *
 * A Radix Trie optimizes a standard trie by collapsing chains of single-child
 * nodes into individual edges labeled with substrings. This reduces memory
 * usage while maintaining O(k) time complexity for all operations, where k
 * is the length of the key string.
 *
 * Key invariant: Every internal node (except root) must have at least 2 children.
 * When this invariant is violated after a deletion, nodes are merged.
 *
 * Every mutating operation (insert, delete) and search returns a detailed
 * step-by-step operation log so the UI can animate the traversal path,
 * splits, and merges visually.
 */

/**
 * Represents a single node in the Radix Trie.
 * Each node can have multiple children connected via labeled edges.
 * Leaf nodes or marked internal nodes represent complete dictionary words.
 */
class RadixTrieNode {
  /**
   * Creates a new RadixTrieNode.
   * @param {string} id - Unique identifier for this node (used for visualization/animation tracking).
   */
  constructor(id) {
    /** @type {string} Unique identifier for animation tracking */
    this.id = id;

    /**
     * @type {Map<string, RadixTrieNode>}
     * Children map where key = edge label string, value = child node.
     * In a radix trie, edge labels can be multi-character strings.
     */
    this.children = new Map();

    /** @type {boolean} Whether this node marks the end of a complete word */
    this.isEndOfWord = false;

    /** @type {string|null} The complete word stored at this node (if isEndOfWord is true) */
    this.word = null;

    /** @type {string|null} The definition/meaning of the word */
    this.meaning = null;
  }
}

/**
 * Radix Trie data structure for indexing English dictionary words.
 *
 * Supports insert, delete, and search operations. Each operation returns
 * a detailed array of "steps" describing the traversal path and structural
 * changes, enabling the UI to animate the process step by step.
 *
 * Step types emitted:
 * - "visit"       : A node is being visited during traversal
 * - "compare"     : An edge label is being compared with the search key
 * - "split"       : An edge is being split into two (during insertion)
 * - "create-leaf" : A new leaf node is created
 * - "mark-word"   : A node is marked as end-of-word
 * - "delete-mark" : A node's end-of-word flag is removed
 * - "remove"      : A leaf node is pruned from the tree
 * - "merge"       : Two edges are merged after deletion (compression)
 * - "found"       : Search found the target word
 * - "not-found"   : Search did not find the target word
 * - "complete"    : Operation completed
 */
class RadixTrie {
  /**
   * Creates a new, empty Radix Trie with only a root node.
   */
  constructor() {
    /** @type {number} Counter for generating unique node IDs */
    this._nextId = 0;

    /** @type {RadixTrieNode} The root node of the trie */
    this.root = this._createNode();
  }

  /**
   * Creates a new node with an auto-incremented unique ID.
   * @returns {RadixTrieNode} A fresh node instance.
   * @private
   */
  _createNode() {
    return new RadixTrieNode(`n${this._nextId++}`);
  }

  /**
   * Computes the longest common prefix between two strings.
   * @param {string} a - First string.
   * @param {string} b - Second string.
   * @returns {string} The longest common prefix.
   * @private
   */
  _commonPrefix(a, b) {
    let i = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i++;
    return a.substring(0, i);
  }

  /**
   * Inserts a word with its meaning into the Radix Trie.
   *
   * Algorithm:
   * 1. Start at root, compare remaining key with each child's edge label.
   * 2. If no matching edge: create a new leaf with the remaining key.
   * 3. If edge fully matches: descend into child and repeat.
   * 4. If edge partially matches: split the edge at the divergence point,
   *    creating an intermediate node with two children.
   *
   * @param {string} word - The English word to insert.
   * @param {string} meaning - The definition of the word.
   * @returns {Array<Object>} Array of animation steps describing the operation.
   */
  insert(word, meaning) {
    const steps = [];
    const lowerWord = word.toLowerCase().trim();
    let current = this.root;
    let remaining = lowerWord;

    steps.push({ type: 'visit', nodeId: current.id, label: 'ROOT' });

    while (remaining.length > 0) {
      let matched = false;

      for (const [edgeLabel, child] of current.children) {
        const prefix = this._commonPrefix(remaining, edgeLabel);
        if (prefix.length === 0) continue;

        matched = true;
        steps.push({ type: 'compare', nodeId: child.id, edgeLabel, prefix, remaining });

        if (prefix === edgeLabel && prefix === remaining) {
          /* --- Exact match: word already exists as a path --- */
          steps.push({ type: 'visit', nodeId: child.id, label: edgeLabel });
          child.isEndOfWord = true;
          child.word = word;
          child.meaning = meaning;
          steps.push({ type: 'mark-word', nodeId: child.id, word });
          return steps;
        }

        if (prefix === edgeLabel) {
          /* --- Full edge match: descend and continue with remainder --- */
          steps.push({ type: 'visit', nodeId: child.id, label: edgeLabel });
          current = child;
          remaining = remaining.substring(prefix.length);
          break;
        }

        /* --- Partial match: SPLIT the edge --- */
        const existingSuffix = edgeLabel.substring(prefix.length);
        const newSuffix = remaining.substring(prefix.length);
        const intermediate = this._createNode();

        steps.push({
          type: 'split',
          parentId: current.id,
          oldChildId: child.id,
          intermediateId: intermediate.id,
          oldEdgeLabel: edgeLabel,
          prefix,
          existingSuffix,
          newSuffix
        });

        /* Rewire: parent → [prefix] → intermediate → [existingSuffix] → oldChild */
        current.children.delete(edgeLabel);
        current.children.set(prefix, intermediate);
        intermediate.children.set(existingSuffix, child);

        if (newSuffix.length === 0) {
          /* New word ends exactly at split point */
          intermediate.isEndOfWord = true;
          intermediate.word = word;
          intermediate.meaning = meaning;
          steps.push({ type: 'mark-word', nodeId: intermediate.id, word });
        } else {
          /* Create new leaf for the remaining suffix */
          const newLeaf = this._createNode();
          newLeaf.isEndOfWord = true;
          newLeaf.word = word;
          newLeaf.meaning = meaning;
          intermediate.children.set(newSuffix, newLeaf);
          steps.push({
            type: 'create-leaf',
            nodeId: newLeaf.id,
            parentId: intermediate.id,
            edgeLabel: newSuffix,
            word
          });
        }
        return steps;
      }

      if (!matched) {
        /* --- No matching edge found: create new leaf --- */
        const newLeaf = this._createNode();
        newLeaf.isEndOfWord = true;
        newLeaf.word = word;
        newLeaf.meaning = meaning;
        current.children.set(remaining, newLeaf);
        steps.push({
          type: 'create-leaf',
          nodeId: newLeaf.id,
          parentId: current.id,
          edgeLabel: remaining,
          word
        });
        return steps;
      }
    }

    /* Remaining is empty — current node becomes end-of-word */
    if (!current.isEndOfWord) {
      current.isEndOfWord = true;
      current.word = word;
      current.meaning = meaning;
      steps.push({ type: 'mark-word', nodeId: current.id, word });
    }
    return steps;
  }

  /**
   * Searches for a word in the Radix Trie.
   *
   * Algorithm:
   * 1. Start at root, match remaining key against child edge labels.
   * 2. If full edge match: descend and continue.
   * 3. If partial or no match: word not found.
   * 4. If remaining is empty and current node is end-of-word: found.
   *
   * @param {string} word - The word to search for.
   * @returns {Object} Result with { steps, found, word, meaning }.
   */
  search(word) {
    const steps = [];
    const lowerWord = word.toLowerCase().trim();
    let current = this.root;
    let remaining = lowerWord;

    steps.push({ type: 'visit', nodeId: current.id, label: 'ROOT' });

    while (remaining.length > 0) {
      let matched = false;

      for (const [edgeLabel, child] of current.children) {
        const prefix = this._commonPrefix(remaining, edgeLabel);
        if (prefix.length === 0) continue;

        matched = true;
        steps.push({ type: 'compare', nodeId: child.id, edgeLabel, prefix, remaining });

        if (prefix === edgeLabel) {
          steps.push({ type: 'visit', nodeId: child.id, label: edgeLabel });
          current = child;
          remaining = remaining.substring(prefix.length);
          break;
        } else {
          steps.push({ type: 'not-found', word, reason: 'partial-edge-match' });
          return { steps, found: false, word, meaning: null };
        }
      }

      if (!matched) {
        steps.push({ type: 'not-found', word, reason: 'no-matching-edge' });
        return { steps, found: false, word, meaning: null };
      }
    }

    if (current.isEndOfWord) {
      steps.push({ type: 'found', nodeId: current.id, word: current.word, meaning: current.meaning });
      return { steps, found: true, word: current.word, meaning: current.meaning };
    } else {
      steps.push({ type: 'not-found', word, reason: 'prefix-only' });
      return { steps, found: false, word, meaning: null };
    }
  }

  /**
   * Deletes a word from the Radix Trie.
   *
   * Algorithm:
   * 1. Traverse to find the node marked as end-of-word.
   * 2. Unmark the end-of-word flag.
   * 3. If the node is now a childless leaf: prune it from parent.
   * 4. After pruning, if parent has only one remaining child and is not
   *    a word-node: merge parent with its child (compress edges).
   * 5. If current node has exactly one child and is no longer a word:
   *    merge with its child.
   *
   * @param {string} word - The word to delete.
   * @returns {Object} Result with { steps, success, word }.
   */
  delete(word) {
    const steps = [];
    const lowerWord = word.toLowerCase().trim();
    /** @type {Array<{node: RadixTrieNode, edgeLabel: string|null, parent: RadixTrieNode|null}>} */
    const path = [];
    let current = this.root;
    let remaining = lowerWord;

    steps.push({ type: 'visit', nodeId: current.id, label: 'ROOT' });
    path.push({ node: current, edgeLabel: null, parent: null });

    /* Phase 1: Find the target node */
    while (remaining.length > 0) {
      let matched = false;
      for (const [edgeLabel, child] of current.children) {
        const prefix = this._commonPrefix(remaining, edgeLabel);
        if (prefix.length === 0) continue;

        if (prefix !== edgeLabel) {
          steps.push({ type: 'not-found', word, reason: 'partial-edge-match' });
          return { steps, success: false, word };
        }

        matched = true;
        steps.push({ type: 'visit', nodeId: child.id, label: edgeLabel });
        path.push({ node: child, edgeLabel, parent: current });
        current = child;
        remaining = remaining.substring(prefix.length);
        break;
      }
      if (!matched) {
        steps.push({ type: 'not-found', word, reason: 'no-matching-edge' });
        return { steps, success: false, word };
      }
    }

    if (!current.isEndOfWord) {
      steps.push({ type: 'not-found', word, reason: 'not-a-word' });
      return { steps, success: false, word };
    }

    /* Phase 2: Unmark the word */
    steps.push({ type: 'delete-mark', nodeId: current.id, word });
    current.isEndOfWord = false;
    current.word = null;
    current.meaning = null;

    /* Phase 3: Prune and merge */
    if (current.children.size === 0 && path.length > 1) {
      /* Current is a leaf — remove it */
      const entry = path[path.length - 1];
      entry.parent.children.delete(entry.edgeLabel);
      steps.push({ type: 'remove', nodeId: current.id, parentId: entry.parent.id, edgeLabel: entry.edgeLabel });

      /* Check if parent should be merged */
      const parent = entry.parent;
      if (parent !== this.root && parent.children.size === 1 && !parent.isEndOfWord) {
        this._mergeNode(parent, path, steps);
      }
    } else if (current.children.size === 1 && current !== this.root) {
      /* Current has exactly one child — merge */
      this._mergeNode(current, path, steps);
    }

    steps.push({ type: 'complete', success: true, word });
    return { steps, success: true, word };
  }

  /**
   * Merges a node with its single child to maintain the radix trie
   * compression invariant (no single-child internal nodes that aren't words).
   *
   * @param {RadixTrieNode} node - The node to merge (must have exactly 1 child).
   * @param {Array<Object>} path - The traversal path from root to the deleted node.
   * @param {Array<Object>} steps - The animation steps array to append to.
   * @private
   */
  _mergeNode(node, path, steps) {
    const [childEdge, childNode] = [...node.children.entries()][0];

    /* Find the grandparent and the edge label connecting grandparent → node */
    let grandparent = null;
    let gpEdgeLabel = null;
    for (const entry of path) {
      if (entry.node === node) {
        grandparent = entry.parent;
        gpEdgeLabel = entry.edgeLabel;
        break;
      }
    }

    if (grandparent && gpEdgeLabel) {
      const mergedLabel = gpEdgeLabel + childEdge;
      grandparent.children.delete(gpEdgeLabel);
      grandparent.children.set(mergedLabel, childNode);
      steps.push({
        type: 'merge',
        removedNodeId: node.id,
        survivingNodeId: childNode.id,
        grandparentId: grandparent.id,
        oldEdge1: gpEdgeLabel,
        oldEdge2: childEdge,
        newEdge: mergedLabel
      });
    }
  }

  /**
   * Converts the entire trie to a hierarchical JSON structure
   * suitable for D3.js tree layout rendering.
   *
   * Output format per node:
   * {
   *   id: string,         // unique node ID
   *   edgeLabel: string,   // label on the incoming edge (empty for root)
   *   isWord: boolean,     // whether this node marks a complete word
   *   word: string,        // the complete word (if isWord)
   *   meaning: string,     // the definition (if isWord)
   *   children: Array      // child nodes
   * }
   *
   * @returns {Object} Hierarchical JSON representation of the trie.
   */
  toJSON() {
    /**
     * Recursively serializes a node and its subtree.
     * @param {RadixTrieNode} node - Current node to serialize.
     * @param {string} edgeLabel - The edge label connecting parent to this node.
     * @returns {Object} Serialized node with children.
     */
    function serialize(node, edgeLabel = '') {
      const children = [];
      const sortedEntries = [...node.children.entries()].sort((a, b) => a[0].localeCompare(b[0]));
      for (const [label, child] of sortedEntries) {
        children.push(serialize(child, label));
      }
      return {
        id: node.id,
        edgeLabel,
        isWord: node.isEndOfWord,
        word: node.word || '',
        meaning: node.meaning || '',
        children
      };
    }
    return serialize(this.root);
  }

  /**
   * Returns all words currently stored in the trie, sorted alphabetically.
   * @returns {Array<{word: string, meaning: string}>} Array of word-meaning pairs.
   */
  getAllWords() {
    const words = [];
    /**
     * DFS traversal to collect all words.
     * @param {RadixTrieNode} node - Current node.
     */
    function traverse(node) {
      if (node.isEndOfWord) {
        words.push({ word: node.word, meaning: node.meaning });
      }
      for (const child of node.children.values()) {
        traverse(child);
      }
    }
    traverse(this.root);
    return words.sort((a, b) => a.word.localeCompare(b.word));
  }
}

module.exports = { RadixTrie, RadixTrieNode };
