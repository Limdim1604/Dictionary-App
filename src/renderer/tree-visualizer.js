/**
 * @file tree-visualizer.js
 * @description D3.js-based tree visualization for the Radix Trie.
 *
 * Renders the trie as an SVG tree diagram with:
 * - Rounded rectangle nodes showing edge labels
 * - Links between parent/child with edge label text
 * - Word nodes distinguished by purple accent + star badge
 * - Pan and zoom support via d3.zoom
 * - Smooth D3 transitions for enter/update/exit (node add/move/remove)
 * - Methods to highlight nodes and edges for animation playback
 *
 * The visualizer converts the trie's JSON hierarchy (from RadixTrie.toJSON())
 * into a D3 tree layout, then renders/updates the SVG using the general
 * update pattern (data join with enter, update, exit selections).
 */

/**
 * TreeVisualizer class — manages SVG rendering of the Radix Trie.
 */
class TreeVisualizer {
  /**
   * Creates a new TreeVisualizer and initializes the SVG canvas.
   * @param {string} containerId - The DOM ID of the container element.
   */
  constructor(containerId) {
    /** @type {string} Container element ID */
    this.containerId = containerId;

    /** @type {d3.Selection} The SVG element */
    this.svg = null;

    /** @type {d3.Selection} The main group element (for pan/zoom transforms) */
    this.g = null;

    /** @type {d3.ZoomBehavior} D3 zoom behavior instance */
    this.zoomBehavior = null;

    /** @type {d3.TreeLayout} D3 tree layout generator */
    this.treeLayout = null;

    /** @type {Object|null} Current tree data as D3 hierarchy */
    this.currentData = null;

    /** @type {number} Horizontal spacing between nodes (pixels) */
    this.nodeSpacingX = 160;

    /** @type {number} Vertical spacing between levels (pixels) */
    this.nodeSpacingY = 140;

    /** @type {number} Node rectangle width */
    this.nodeWidth = 70;

    /** @type {number} Node rectangle height */
    this.nodeHeight = 36;

    /** @type {Object} Tooltip DOM element */
    this.tooltip = null;

    /** @type {Map<string, {x: number, y: number}>} Cached node positions by ID */
    this.nodePositions = new Map();

    this._init();
  }

  /**
   * Initializes the SVG canvas, zoom behavior, and tooltip element.
   * @private
   */
  _init() {
    const container = document.getElementById(this.containerId);
    const rect = container.getBoundingClientRect();

    /* Create SVG */
    this.svg = d3.select(`#${this.containerId}`)
      .append('svg')
      .attr('width', '100%')
      .attr('height', '100%');

    /* Main group for pan/zoom */
    this.g = this.svg.append('g').attr('class', 'tree-group');

    /* Sub-groups for layering: links below nodes */
    this.g.append('g').attr('class', 'links-layer');
    this.g.append('g').attr('class', 'edge-labels-layer');
    this.g.append('g').attr('class', 'nodes-layer');

    /* Zoom behavior */
    this.zoomBehavior = d3.zoom()
      .scaleExtent([0.15, 3])
      .on('zoom', (event) => {
        this.g.attr('transform', event.transform);
      });

    this.svg.call(this.zoomBehavior);

    /* Tree layout — using nodeSize + separation for proper spacing */
    this.treeLayout = d3.tree()
      .nodeSize([this.nodeSpacingX, this.nodeSpacingY])
      .separation((a, b) => {
        /* Compute separation based on actual node label widths */
        const widthA = this._nodeWidthFromData(a.data);
        const widthB = this._nodeWidthFromData(b.data);
        const minGap = 24; /* pixels between rectangles */
        const needed = (widthA / 2 + widthB / 2 + minGap) / this.nodeSpacingX;
        /* Siblings need less separation than cousins */
        return a.parent === b.parent ? Math.max(1, needed) : Math.max(1.4, needed * 1.3);
      });

    /* Tooltip */
    this.tooltip = document.createElement('div');
    this.tooltip.className = 'node-tooltip';
    document.body.appendChild(this.tooltip);
  }

  /**
   * Renders or updates the tree visualization with the given trie data.
   * Uses D3's general update pattern for smooth enter/update/exit transitions.
   *
   * @param {Object} treeData - Hierarchical JSON from RadixTrie.toJSON().
   * @param {number} [transitionDuration=600] - Duration of transition animations in ms.
   */
  render(treeData, transitionDuration = 600) {
    if (!treeData) return;

    /* Check if tree is empty (root with no children) */
    const emptyState = document.getElementById('tree-empty-state');
    if (treeData.children.length === 0) {
      if (emptyState) emptyState.classList.remove('hidden');
      this.g.select('.links-layer').selectAll('*').remove();
      this.g.select('.edge-labels-layer').selectAll('*').remove();
      this.g.select('.nodes-layer').selectAll('*').remove();
      this.currentData = null;
      return;
    }
    if (emptyState) emptyState.classList.add('hidden');

    /* Convert to D3 hierarchy */
    const root = d3.hierarchy(treeData, d => d.children);

    /* Apply the tree layout (nodeSize mode — no .size() call needed) */
    this.treeLayout(root);

    /* Cache node positions */
    this.nodePositions.clear();
    root.each(d => {
      this.nodePositions.set(d.data.id, { x: d.x, y: d.y });
    });

    this.currentData = root;

    const t = d3.transition().duration(transitionDuration).ease(d3.easeCubicInOut);

    this._renderLinks(root, t);
    this._renderEdgeLabels(root, t);
    this._renderNodes(root, t);
  }

  /**
   * Renders/updates the link lines between nodes.
   * @param {d3.HierarchyNode} root - The D3 hierarchy root.
   * @param {d3.Transition} t - The D3 transition to use.
   * @private
   */
  _renderLinks(root, t) {
    const linksLayer = this.g.select('.links-layer');
    const links = root.links();

    const linkSelection = linksLayer.selectAll('.tree-link')
      .data(links, d => `${d.source.data.id}-${d.target.data.id}`);

    /* Enter */
    const linkEnter = linkSelection.enter()
      .append('path')
      .attr('class', 'tree-link')
      .attr('d', d => this._linkPath(d.source, d.source))
      .attr('opacity', 0);

    /* Update + Enter */
    linkEnter.merge(linkSelection)
      .transition(t)
      .attr('d', d => this._linkPath(d.source, d.target))
      .attr('opacity', 1);

    /* Exit */
    linkSelection.exit()
      .transition(t)
      .attr('opacity', 0)
      .remove();
  }

  /**
   * Generates a smooth curved path between two nodes.
   * @param {Object} source - Source node with {x, y}.
   * @param {Object} target - Target node with {x, y}.
   * @returns {string} SVG path data string.
   * @private
   */
  _linkPath(source, target) {
    const midY = (source.y + target.y) / 2;
    return `M${source.x},${source.y + this.nodeHeight / 2}
            C${source.x},${midY}
             ${target.x},${midY}
             ${target.x},${target.y - this.nodeHeight / 2}`;
  }

  /**
   * Renders/updates the edge label text along links.
   * @param {d3.HierarchyNode} root - The D3 hierarchy root.
   * @param {d3.Transition} t - The D3 transition to use.
   * @private
   */
  _renderEdgeLabels(root, t) {
    const labelsLayer = this.g.select('.edge-labels-layer');
    const links = root.links();

    const labelSelection = labelsLayer.selectAll('.edge-label')
      .data(links, d => `label-${d.source.data.id}-${d.target.data.id}`);

    /* Enter */
    const labelEnter = labelSelection.enter()
      .append('text')
      .attr('class', 'edge-label')
      .attr('x', d => d.source.x)
      .attr('y', d => d.source.y)
      .attr('opacity', 0)
      .text(d => d.target.data.edgeLabel);

    /* Update + Enter */
    labelEnter.merge(labelSelection)
      .transition(t)
      .attr('x', d => (d.source.x + d.target.x) / 2)
      .attr('y', d => (d.source.y + d.target.y) / 2 - 6)
      .attr('opacity', 1)
      .text(d => d.target.data.edgeLabel);

    /* Exit */
    labelSelection.exit()
      .transition(t)
      .attr('opacity', 0)
      .remove();
  }

  /**
   * Renders/updates the tree nodes (rectangles + labels).
   * @param {d3.HierarchyNode} root - The D3 hierarchy root.
   * @param {d3.Transition} t - The D3 transition to use.
   * @private
   */
  _renderNodes(root, t) {
    const nodesLayer = this.g.select('.nodes-layer');
    const nodes = root.descendants();

    const nodeSelection = nodesLayer.selectAll('.tree-node')
      .data(nodes, d => d.data.id);

    /* Enter */
    const nodeEnter = nodeSelection.enter()
      .append('g')
      .attr('class', d => {
        let cls = 'tree-node';
        if (d.depth === 0) cls += ' node-root';
        if (d.data.isWord) cls += ' node-word';
        return cls;
      })
      .attr('data-id', d => d.data.id)
      .attr('data-depth', d => d.depth)
      .attr('transform', d => {
        const parent = d.parent || d;
        return `translate(${parent.x},${parent.y})`;
      })
      .attr('opacity', 0);

    /* Node rectangle */
    nodeEnter.append('rect')
      .attr('class', 'node-rect')
      .attr('width', d => this._nodeWidth(d))
      .attr('height', this.nodeHeight)
      .attr('x', d => -this._nodeWidth(d) / 2)
      .attr('y', -this.nodeHeight / 2);

    /* Node label */
    nodeEnter.append('text')
      .attr('class', 'node-label')
      .attr('y', d => d.data.isWord ? -3 : 0)
      .text(d => d.depth === 0 ? 'ROOT' : d.data.edgeLabel);

    /* Word badge (★) */
    nodeEnter.filter(d => d.data.isWord)
      .append('text')
      .attr('class', 'node-word-badge')
      .attr('y', 12)
      .text('★ ' + '');

    /* Word text below */
    nodeEnter.filter(d => d.data.isWord)
      .append('text')
      .attr('class', 'node-word-text')
      .attr('y', this.nodeHeight / 2 + 14)
      .text(d => d.data.word);

    /* Tooltip events */
    nodeEnter
      .on('mouseenter', (event, d) => this._showTooltip(event, d))
      .on('mousemove', (event) => this._moveTooltip(event))
      .on('mouseleave', () => this._hideTooltip());

    /* Update + Enter: transition to new positions */
    const nodeUpdate = nodeEnter.merge(nodeSelection);

    nodeUpdate
      .attr('class', d => {
        let cls = 'tree-node';
        if (d.depth === 0) cls += ' node-root';
        if (d.data.isWord) cls += ' node-word';
        /* Preserve highlight classes */
        const existing = nodesLayer.select(`[data-id="${d.data.id}"]`);
        if (!existing.empty()) {
          const curClass = existing.attr('class') || '';
          const highlights = curClass.split(' ').filter(c => c.startsWith('node-highlight') || c === 'node-pulse');
          cls += ' ' + highlights.join(' ');
        }
        return cls.trim();
      })
      .transition(t)
      .attr('transform', d => `translate(${d.x},${d.y})`)
      .attr('opacity', 1);

    /* Update rect size */
    nodeUpdate.select('.node-rect')
      .transition(t)
      .attr('width', d => this._nodeWidth(d))
      .attr('x', d => -this._nodeWidth(d) / 2);

    /* Update label text */
    nodeUpdate.select('.node-label')
      .text(d => d.depth === 0 ? 'ROOT' : d.data.edgeLabel);

    /* Update word text */
    nodeUpdate.select('.node-word-text')
      .text(d => d.data.word);

    /* Exit */
    nodeSelection.exit()
      .transition(t)
      .attr('opacity', 0)
      .attr('transform', d => {
        const parent = d.parent || d;
        return `translate(${parent.x},${parent.y})`;
      })
      .remove();
  }

  /**
   * Computes the width of a node's rectangle based on its label length.
   * @param {d3.HierarchyNode} d - The D3 hierarchy node.
   * @returns {number} Width in pixels.
   * @private
   */
  _nodeWidth(d) {
    return this._nodeWidthFromData(d.data, d.depth);
  }

  /**
   * Computes the width of a node's rectangle from raw trie data.
   * Used by both _nodeWidth (for rendering) and the separation function
   * (which only has access to hierarchy node, not depth directly from d3).
   * @param {Object} data - The node's data object { edgeLabel, ... }.
   * @param {number} [depth] - Depth in the tree (0 = root).
   * @returns {number} Width in pixels.
   * @private
   */
  _nodeWidthFromData(data, depth) {
    const isRoot = depth === 0 || (data.edgeLabel === '' && !data.word);
    const label = isRoot ? 'ROOT' : (data.edgeLabel || '');
    return Math.max(this.nodeWidth, label.length * 10 + 36);
  }

  /**
   * Shows a tooltip with word information when hovering a word node.
   * @param {MouseEvent} event - The mouse event.
   * @param {d3.HierarchyNode} d - The hovered node data.
   * @private
   */
  _showTooltip(event, d) {
    if (!d.data.isWord) return;
    this.tooltip.innerHTML = `
      <div class="tooltip-word">${d.data.word}</div>
      <div class="tooltip-meaning">${d.data.meaning}</div>
    `;
    this.tooltip.classList.add('visible');
    this._moveTooltip(event);
  }

  /**
   * Moves the tooltip to follow the mouse cursor.
   * @param {MouseEvent} event - The mouse event.
   * @private
   */
  _moveTooltip(event) {
    this.tooltip.style.left = (event.clientX + 14) + 'px';
    this.tooltip.style.top = (event.clientY - 10) + 'px';
  }

  /**
   * Hides the tooltip.
   * @private
   */
  _hideTooltip() {
    this.tooltip.classList.remove('visible');
  }

  /* ═══════════════════════════════════════════
     HIGHLIGHT METHODS (used by AnimationPipeline)
     ═══════════════════════════════════════════ */

  /**
   * Adds a highlight class to a specific node by its ID.
   * @param {string} nodeId - The unique node ID.
   * @param {string} colorClass - One of 'blue', 'green', 'red', 'amber'.
   */
  highlightNode(nodeId, colorClass) {
    const node = this.g.select(`[data-id="${nodeId}"]`);
    if (!node.empty()) {
      node.classed(`node-highlight-${colorClass}`, true);
      node.classed('node-pulse', true);
      /* Remove pulse class after animation */
      setTimeout(() => node.classed('node-pulse', false), 600);
    }
  }

  /**
   * Highlights the edge (link) between two nodes.
   * @param {string} sourceId - Parent node ID.
   * @param {string} targetId - Child node ID.
   * @param {string} colorClass - One of 'blue', 'green', 'red', 'amber'.
   */
  highlightEdge(sourceId, targetId, colorClass) {
    const linksLayer = this.g.select('.links-layer');
    linksLayer.selectAll('.tree-link')
      .filter(d => d.source.data.id === sourceId && d.target.data.id === targetId)
      .classed(`highlight-${colorClass}`, true)
      .classed('highlighted', true);

    /* Also highlight edge label */
    const labelsLayer = this.g.select('.edge-labels-layer');
    labelsLayer.selectAll('.edge-label')
      .filter(d => d.source.data.id === sourceId && d.target.data.id === targetId)
      .classed('highlighted', true);
  }

  /**
   * Removes all highlight classes from all nodes and edges.
   */
  clearHighlights() {
    this.g.selectAll('.tree-node')
      .classed('node-highlight-blue', false)
      .classed('node-highlight-green', false)
      .classed('node-highlight-red', false)
      .classed('node-highlight-amber', false)
      .classed('node-pulse', false);

    this.g.selectAll('.tree-link')
      .classed('highlighted', false)
      .classed('highlight-blue', false)
      .classed('highlight-green', false)
      .classed('highlight-red', false)
      .classed('highlight-amber', false);

    this.g.selectAll('.edge-label')
      .classed('highlighted', false);
  }

  /**
   * Hides the ROOT node visually during animations to prevent its label
   * from overlapping with traversal step text or transition artifacts.
   * The ROOT node group's opacity is set to 0 with a quick fade.
   */
  hideRootNode() {
    this.g.select('.nodes-layer')
      .selectAll('[data-depth="0"]')
      .transition().duration(150)
      .attr('opacity', 0);
  }

  /**
   * Restores the ROOT node to full visibility after an animation completes.
   * Fades it back in smoothly so it doesn't pop in abruptly.
   */
  showRootNode() {
    this.g.select('.nodes-layer')
      .selectAll('[data-depth="0"]')
      .transition().duration(300)
      .attr('opacity', 1);
  }

  /**
   * Centers and fits the tree visualization within the SVG viewport.
   * Computes the bounding box of all nodes and applies a zoom transform.
   */
  fitToView() {
    if (!this.currentData) return;

    const svgNode = this.svg.node();
    const { width, height } = svgNode.getBoundingClientRect();
    const gNode = this.g.node();
    const bbox = gNode.getBBox();

    if (bbox.width === 0 || bbox.height === 0) return;

    const padding = 60;
    const scaleX = (width - padding * 2) / bbox.width;
    const scaleY = (height - padding * 2) / bbox.height;
    const scale = Math.min(scaleX, scaleY, 1.5);

    const centerX = width / 2 - (bbox.x + bbox.width / 2) * scale;
    const centerY = padding - bbox.y * scale + 20;

    this.svg.transition()
      .duration(500)
      .call(
        this.zoomBehavior.transform,
        d3.zoomIdentity.translate(centerX, centerY).scale(scale)
      );
  }
}
