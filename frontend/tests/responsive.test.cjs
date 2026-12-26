const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const postcss = require('postcss');

const css = postcss.parse(fs.readFileSync(path.join(__dirname, '../src/style.css'), 'utf8'));

// Checks declared responsive rules at each width. This is a static CSS check,
// not a browser layout or visual-overflow test.
function property(selector, name, width) {
  let value;
  function visit(nodes) {
    for (const node of nodes || []) {
      if (node.type === 'atrule' && node.name === 'media') {
        const bounds = [...node.params.matchAll(/(min|max)-width:\s*(\d+)px/g)];
        if (bounds.length && bounds.every(([, kind, number]) =>
          kind === 'min' ? width >= Number(number) : width <= Number(number))) {
          visit(node.nodes);
        }
      } else if (node.type === 'rule' && node.selectors.includes(selector)) {
        for (const decl of node.nodes) {
          if (decl.type === 'decl' && decl.prop === name) value = decl.value;
        }
      }
    }
  }
  visit(css.nodes);
  return value;
}

for (const width of [320, 360, 375, 390, 600, 768, 1024, 1366]) {
  test('responsive CSS contracts at ' + width + 'px', () => {
    assert.equal(property('.main', 'min-width', width), '0');
    assert.equal(property('.table-scroll', 'overflow', width), 'auto');
    assert.equal(property('.modal', 'overflow', width), 'auto');
    assert.equal(property('.chart', 'height', width), '238px');
    assert.equal(property('.main', 'margin-left', width),
      width <= 850 ? '0' : width <= 1100 ? '205px' : '238px');
    assert.equal(property('.mobile-menu', 'display', width),
      width <= 850 ? 'grid' : 'none');
    if (width <= 720) {
      assert.equal(property('.chat-sidebar', 'display', width), 'none');
      assert.equal(property('.mobile-chat-history', 'display', width), 'block');
      assert.equal(property('.chart-grid', 'grid-template-columns', width), 'minmax(0,1fr)');
    }
    if (width <= 600) {
      assert.equal(property('.mobile-search-toggle', 'display', width), 'inline-grid');
      assert.equal(property('.top-actions>.search-box.search-open', 'display', width), 'flex');
      assert.equal(property('.chat-head .secondary', 'white-space', width), 'normal');
      assert.equal(property('.settings-row', 'flex-wrap', width), 'wrap');
      assert.equal(property('.pagination', 'flex-wrap', width), 'wrap');
      assert.equal(property('.table-toolbar>.search-box', 'max-width', width), '100%');
    }
    if (width <= 850) {
      assert.equal(property('.metrics', 'grid-template-columns', width), 'repeat(2,minmax(0,1fr))');
      assert.equal(property('.chat-head', 'flex-wrap', width), 'wrap');
      assert.equal(property('.modal-head', 'flex-wrap', width), 'wrap');
    }
    if (width <= 400) {
      assert.equal(property('.metric strong', 'font-size', width), 'clamp(20px,6vw,25px)');
      assert.equal(property('.modal-head h2', 'flex', width), '1');
      assert.equal(property('.chat-main .composer', 'gap', width), '4px');
    }
    assert.equal(property('.insight-strip>div', 'min-width', width), '0');
    assert.equal(property('.modal-head h2', 'overflow-wrap', width), 'anywhere');
    assert.equal(property('.search-results', 'right', width), '0');
    assert.equal(property('.notification-pop', 'overflow', width), 'auto');
  });
}
