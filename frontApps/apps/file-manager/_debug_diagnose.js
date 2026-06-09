// 诊断 DOM 节点数量，运行方式：
// 在 DevTools Console 里粘贴这段代码，然后按回车
(function() {
  function countNodes(el) {
    let count = 0;
    function walk(node) {
      if (node.nodeType === 1) {
        count++;
        for (let child of node.childNodes) walk(child);
      }
    }
    walk(el);
    return count;
  }

  const body = document.body;
  const total = countNodes(body);
  const app = document.getElementById('app');
  const appNodes = app ? countNodes(app) : 0;

  // 找出子节点最多的元素
  function findHeaviest(el, depth = 0, maxDepth = 5) {
    if (depth >= maxDepth) return null;
    let heaviest = null;
    let maxChildren = 0;
    for (let child of el.children) {
      const childCount = countNodes(child);
      if (childCount > maxChildren) {
        maxChildren = childCount;
        heaviest = { el: child, count: childCount };
      }
      const sub = findHeaviest(child, depth + 1, maxDepth);
      if (sub && sub.count > maxChildren) {
        maxChildren = sub.count;
        heaviest = sub;
      }
    }
    return heaviest;
  }

  const heaviest = findHeaviest(body, 0, 8);

  console.log('=== DOM 诊断报告 ===');
  console.log(`Body 下总节点数: ${total}`);
  console.log(`#app 下节点数: ${appNodes}`);
  if (heaviest) {
    console.log(`最重的元素 (${heaviest.count} nodes):`, heaviest.el.tagName, heaviest.el.className || '');
    // 打印该元素的标签名统计
    const tagCounts = {};
    function walkTags(el) {
      tagCounts[el.tagName] = (tagCounts[el.tagName] || 0) + 1;
      for (let child of el.children) walkTags(child);
    }
    walkTags(heaviest.el);
    const sorted = Object.entries(tagCounts).sort((a, b) => b[1] - a[1]).slice(0, 10);
    console.log('标签统计 (Top 10):', sorted.map(e => `${e[0]}: ${e[1]}`).join(', '));
  }

  // 检查是否有 display:none 的元素
  const hidden = document.querySelectorAll('[style*="display: none"], [style*="display:none"]');
  console.log(`display:none 元素数量: ${hidden.length}`);
  if (hidden.length > 0) {
    hidden.forEach(el => {
      console.log('  hidden:', el.tagName, el.className ? '.' + el.className : '', el.id ? '#' + el.id : '');
    });
  }

  // 检查是否有 visibility:hidden
  const visHidden = document.querySelectorAll('[style*="visibility: hidden"], [style*="visibility:hidden"]');
  console.log(`visibility:hidden 元素数量: ${visHidden.length}`);

  // 输出内联样式最多的元素
  const withInlineStyle = document.querySelectorAll('[style]');
  console.log(`带内联 style 的元素数量: ${withInlineStyle.length}`);
})();
