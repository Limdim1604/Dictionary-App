# 🌳 Radix-Trie Dictionary

> An Electron desktop application that visualizes the **Radix Trie** data structure as a live, animated English dictionary index.

## Table of Contents

1. [Introduction](#1-introduction)
2. [The Radix-Trie Algorithm](#2-the-radix-trie-algorithm)
3. [Application Architecture](#3-application-architecture)
4. [Installation & Running](#4-installation--running)
5. [Building the App (.exe)](#5-building-the-app-exe)
6. [User Guide](#6-user-guide)
7. [Understanding the Visualization](#7-understanding-the-visualization)
8. [Source Code Structure](#8-source-code-structure)
9. [Generating Docstrings](#9-generating-docstrings)

---

## 1. Introduction

**Radix-Trie Dictionary** is a desktop application built with **Electron** and **Node.js**. It lets you manage an English dictionary and **visually observe** the **Radix Trie** data structure (also known as a Compressed Trie or Patricia Trie) that serves as the index behind the scenes.

![Application Dashboard](image/dashboard.png)
*The main application UI — control panel on the left, live Radix Trie visualization on the right.*

### Key Features

| Feature | Description |
|---|---|
| **Add** | Insert an English word with its definition and watch the trie update in real time. |
| **Delete** | Remove a word and observe tree restructuring (merge / prune). |
| **Search** | Look up the meaning of a word and follow the traversal path on the tree. |
| **Animation** | Every operation is animated step by step — traversal, split, and merge are all shown. |
| **Pan / Zoom** | Freely scroll and zoom the tree canvas for a closer look at any subtree. |
| **Speed Control** | Choose playback speed: 0.5×, 1×, 2×, or 3×. |

---

## 2. The Radix-Trie Algorithm

### 2.1 What is a Trie?

A **Trie** (pronounced "try") is a tree-shaped data structure used to store and retrieve strings. Each node represents **one character**, and the path from the root to a leaf spells out a complete word.

```
         ROOT
        / | \
       a  s  t
      /   |   \
     p    e    h
    / \   |    |
   p   r  a    e
   |      |
   l      r
   |      |
   e      c
          |
          h
```

**Drawback**: Each node holds only one character → very deep trees with many redundant single-child nodes.

### 2.2 Radix Trie — the Compressed Trie

A **Radix Trie** solves this by **compressing** single-child chains into a single edge whose label is the entire shared substring:

```
         ROOT
        / | \
    "app""sea""the"
      /    |     \
    [N1]  [N2]   [N3]
    / \    |
 "le""r" "rch"
  /    \    \
[N4] [N5]  [N6]
apple  apr  search
```

### Key Invariant

> **Every internal node (except the root) must have at least 2 children.**
> If a deletion leaves an internal node with only 1 child, that node must be **merged** with its child.

### 2.3 Operations

#### Insert

1. Start at **ROOT**, compare the word being inserted against each child's edge label.
2. **No matching edge** → create a new leaf node with the remaining suffix.
3. **Full edge match** → descend into that child and repeat with the remainder.
4. **Partial edge match** → **SPLIT** the edge at the divergence point:
   - Create an intermediate node at the common prefix.
   - The original edge becomes two: the shared prefix + the old suffix; a new edge is added for the new suffix.

**Example** — inserting `"apply"` when `"apple"` already exists:

```
Before:  ROOT → "apple" → [apple]

SPLIT at "appl":

After:   ROOT → "appl" → [N_new]
                          /    \
                       "e"    "y"
                        /        \
                    [apple]    [apply]
```

![Adding "apply" — Split Animation](image/add_apply_meaning.png)
*After adding `"apply"`, the edge `"apple"` is split at `"appl"`, creating an intermediate node `l` with two children: `e` (apple) and `y` (apply).*

#### Search

1. From ROOT, compare the edge labels against the target word.
2. Full edge match → descend and continue with the remainder.
3. Remaining input is empty **and** current node is marked end-of-word → **Found**.
4. Otherwise → **Not Found**.

#### Delete

1. Traverse to the node that holds the word (same as Search).
2. Unmark its end-of-word flag.
3. **Node is now a childless leaf** → prune it from its parent (**Prune**).
4. **Parent now has only 1 child** and is not itself an end-of-word → **MERGE**:
   - Concatenate the two edge labels into one.
   - Remove the intermediate node.

**Example** — deleting `"apple"` from a tree that contains both `"apple"` and `"apply"`:

```
Before:  ROOT → "appl" → [N]
                          /   \
                       "e"   "y"
                        /       \
                    [apple]   [apply]

Delete "apple":
- Unmark [apple], prune the leaf
- [N] now has only 1 child → MERGE

After:   ROOT → "apply" → [apply]
```

### 2.4 Complexity

| Operation | Time  | Note                            |
|-----------|-------|---------------------------------|
| Insert    | O(k)  | k = length of the word          |
| Search    | O(k)  | k = length of the word          |
| Delete    | O(k)  | k = length of the word          |
| Space     | O(n)  | n = number of words in the trie |

> **Advantage over Hash Tables**: Radix Tries natively support prefix search and in-order traversal, neither of which a hash table can do efficiently.

---

## 3. Application Architecture

```
┌─────────────────────────────────────────────────┐
│                  Electron App                   │
│  ┌────────────┐      ┌────────────────────────┐ │
│  │Main Process│◄────►│    Renderer Process    │ │
│  │  (main.js) │ IPC  │  (index.html + JS)     │ │
│  │            │      │                        │ │
│  │ Dictionary │      │  TreeVisualizer (D3.js)│ │
│  │ RadixTrie  │      │  AnimationPipeline     │ │
│  │ File I/O   │      │  UI Controls           │ │
│  └────────────┘      └────────────────────────┘ │
│         ▲                                       │
│         │ contextBridge (preload.js)            │
└─────────┴───────────────────────────────────────┘
```

- **Main Process** — manages the window, runs the Radix Trie logic, reads and writes the JSON data file.
- **Renderer Process** — renders the UI, drives the D3.js tree visualization, and plays animations.
- **Preload Bridge** — a secure `contextBridge` that exposes a limited API from the main process to the renderer (no `nodeIntegration`).

---

## 4. Installation & Running

### System Requirements

- **Node.js** ≥ 16.4.0
- **npm** (bundled with Node.js)
- **Git** (recommended)
- OS: Windows 10 / 11

### Steps

```bash
# 1. Navigate to the project directory
cd path/to/Radix-Trie

# 2. Install dependencies
npm install

# 3. Launch the app in development mode
npm start
```

### Available Scripts

| Command          | Description                                        |
|------------------|----------------------------------------------------|
| `npm start`      | Launch the app in development mode                 |
| `npm run make`   | Build a Windows installer (.exe)                   |
| `npm run docs`   | Extract all docstrings to `docstring.txt`          |

---

## 5. Building the App (.exe)

To produce a Windows installer:

```bash
npm run make
```

When the build finishes, the installer is located at:

```
out/make/squirrel.windows/x64/
  └── RadixTrieDictionary-Setup.exe
```

> **Note**: The first build may take several minutes because Electron's binary must be downloaded.

### Portable ZIP

A portable ZIP (no installation required) is also created at:

```
out/make/zip/win32/x64/
  └── RadixTrieDictionary-win32-x64-1.0.0.zip
```

---

## 6. User Guide

### 6.1 Main Interface

The application consists of three zones:

| # | Zone              | Location    | Purpose                                                   |
|---|-------------------|-------------|-----------------------------------------------------------|
| 1 | **Header**        | Top bar     | App title, animation speed selector, Reset and Fit buttons|
| 2 | **Control Panel** | Left sidebar| Word / meaning inputs, Add / Delete / Search buttons, result display, operation log |
| 3 | **Tree Display**  | Right area  | Live SVG Radix Trie — supports pan and zoom               |

### 6.2 Adding a Word

1. Type an English word in the **"Word"** field.
2. Type its definition in the **"Meaning"** field.
3. Click **＋ Add** (or press **Enter** while in the Meaning field).
4. Watch the animation:
   - The traversal path from ROOT is highlighted in **blue**.
   - If a split is required, the tree transitions smoothly and the new intermediate node glows **amber**.
   - The newly created leaf node appears in **green**.

### 6.3 Deleting a Word

1. Type the word you want to remove in the **"Word"** field.
2. Click **✕ Delete**.
3. Watch the animation:
   - The search traversal path is highlighted in **blue**.
   - The matched node flashes **red** when unmarked.
   - If a merge follows, the tree transitions smoothly and the surviving node glows **amber**.

### 6.4 Searching for a Word

1. Type the word you want to look up in the **"Word"** field.
2. Click **⌕ Search** (or press **Enter** while the Meaning field is empty).
3. Watch the animation:
   - The traversal path is highlighted in **blue**.
   - **Found** → the target node pulses **green** and the definition appears in the Result panel.
   - **Not found** → the last visited node flashes **red**.

### 6.5 Animation Speed

Use the speed selector in the top-right corner of the header:

| Speed  | Effect                                              |
|--------|-----------------------------------------------------|
| **0.5×** | Slow — best for studying each individual step     |
| **1×**   | Default — comfortable pace                        |
| **2×**   | Fast — for users already familiar with the app    |
| **3×**   | Very fast — quick overview                        |

### 6.6 Pan & Zoom

- **Scroll wheel** — zoom in / out
- **Click and drag** — pan the canvas
- **⊞ Fit button** — automatically center and scale the tree to fit the viewport

### 6.7 Resetting the Dictionary

Click **↺ Reset** to restore the dictionary to its default set of words.

### 6.8 Keyboard Shortcuts

| Key            | Action                                              |
|----------------|-----------------------------------------------------|
| `Enter`        | Search (when the Meaning field is empty)            |
| `Enter`        | Add word (when the Meaning field has content)       |
| `Ctrl + Enter` | Add word (from the Meaning field)                   |

---

## 7. Understanding the Visualization

### 7.1 Color Legend

| Color | Meaning |
|-------|---------|
| 🔵 **Blue** (`#3b82f6`) | Active traversal path |
| 🟢 **Green** (`#10b981`) | Found / successfully added |
| 🔴 **Red** (`#f43f5e`) | Not found / deleted |
| 🟡 **Amber** (`#f59e0b`) | Split point / merge result |
| 🟣 **Purple** (`#a78bfa`) | Word node (marked with ★) |
| ⚫ **Gray** (`#475569`) | Internal junction node |

### 7.2 Node Anatomy

```
┌────────────┐
│   "app"    │  ← Edge label — the substring stored on the incoming edge
│            │
│  ★ apple   │  ← ★ means this node marks a complete dictionary word
└────────────┘
```

- **ROOT node** — the tree root, always at the top. Has no incoming edge label.
- **Word node** — purple border + ★ badge + full word displayed below the rectangle.
- **Internal node** — dark border, no ★; acts as a junction between prefixes.

### 7.3 Reading the Split Animation

When you add a word that shares a prefix with an existing edge:

```
Step 1: Traverse from ROOT to the node with the matching edge   [blue]
Step 2: Partial match detected                                   [amber]
Step 3: Tree restructures — the old edge is split               [smooth transition]
Step 4: New leaf appears                                         [green]
```

### 7.4 Reading the Merge Animation

When deleting a word leaves an internal node with only one child:

```
Step 1: Traverse from ROOT to the word node                     [blue]
Step 2: End-of-word flag removed                                [red]
Step 3: Leaf pruned from the tree                               [red → disappears]
Step 4: Parent merged with its sole child — two edges become one [amber, smooth transition]
```

### 7.5 Tooltips

Hover over any word node (★) to see a tooltip showing the complete word and its definition.

---

## 8. Source Code Structure

```
Radix-Trie/
├── package.json            # npm configuration, scripts, dependencies
├── forge.config.js         # Electron Forge build configuration (.exe)
├── generate-docs.js        # Docstring extraction script
├── README.md               # This file
├── image/
│   ├── dashboard.png       # Screenshot of the main UI
│   └── add_apply_meaning.png  # Screenshot of the Add / Split animation
├── data/
│   └── dictionary.json     # Default dictionary data
├── src/
│   ├── main.js             # Electron Main Process
│   ├── preload.js          # Context bridge (security layer)
│   ├── core/
│   │   ├── radix-trie.js   # Radix Trie data structure implementation
│   │   └── dictionary.js   # Dictionary store (CRUD + JSON persistence)
│   └── renderer/
│       ├── index.html      # Main HTML shell
│       ├── index.css       # Design system (dark theme, animations)
│       ├── renderer.js     # UI event handling and API orchestration
│       ├── tree-visualizer.js  # D3.js SVG tree rendering
│       └── animation.js    # Step-by-step animation pipeline
└── assets/
    └── icon.png            # Application icon
```

### File Descriptions

| File | Role |
|------|------|
| `radix-trie.js` | Implements `RadixTrieNode` and `RadixTrie` with `insert`, `delete`, `search`, `toJSON`, `getAllWords`. Every operation returns a typed step array for animation. |
| `dictionary.js` | Manages the word → meaning mapping, loads/saves `dictionary.json`, coordinates with the Radix Trie index. |
| `main.js` | Electron main process: creates the BrowserWindow, registers six IPC handlers. |
| `preload.js` | Secure bridge: exposes `window.api` (`addWord`, `deleteWord`, `searchWord`, …) via `contextBridge`. |
| `index.html` | App shell: two-column layout with sidebar and tree canvas. |
| `index.css` | Full design system: dark glassmorphism theme, gradient buttons, SVG node styles, CSS animations. |
| `renderer.js` | Handles button clicks and keyboard shortcuts, calls `window.api`, feeds results to animation pipeline. |
| `tree-visualizer.js` | D3.js tree layout and SVG rendering with enter / update / exit transitions, zoom/pan, and highlight methods. |
| `animation.js` | Replays trie operation steps as timed visual animations with configurable speed and cancellation support. |
| `generate-docs.js` | Scans all `.js` source files, extracts JSDoc `/** … */` blocks, and writes them to `docstring.txt`. |

---

## 9. Generating Docstrings

Run the following command to extract all JSDoc comments from the source code into a single file:

```bash
npm run docs
```

The output is saved to `docstring.txt` in the project root. It lists every docstring grouped by source file, with the starting line number for each block.

---

## License

MIT License © 2026
