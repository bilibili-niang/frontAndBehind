const puppeteer = require('/tmp/pup/node_modules/puppeteer');
(async () => {
  const browser = await puppeteer.launch({
    headless: 'new',
    executablePath: '/root/.cache/puppeteer/chrome/linux-151.0.7922.71/chrome-linux64/chrome',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  const consoleMsgs = [];
  page.on('console', (m) => consoleMsgs.push(`${m.type()}: ${m.text()}`));
  page.on('pageerror', (e) => consoleMsgs.push(`PAGEERROR: ${e.message}`));

  await page.goto('http://localhost:3300/pkg-admin/', { waitUntil: 'networkidle0' });
  await new Promise(r => setTimeout(r, 2000));

  const data = await page.evaluate(() => {
    const sections = ['hero', 'features', 'statistics', 'templates', 'advantages', 'bottom-reveal'];
    const out = {};
    for (const k of sections) {
      const el = document.querySelector(`.${k}-section`);
      if (!el) { out[k] = 'NOT IN DOM'; continue; }
      const inner = el.querySelector('.__inner, [class*="__inner"]') || el;
      out[k] = {
        tag: el.tagName,
        childCount: el.children.length,
        innerHTMLLen: el.innerHTML.length,
        firstChildHTML: el.children[0]?.outerHTML?.slice(0, 200) || 'no children',
        rect: { w: el.getBoundingClientRect().width, h: el.getBoundingClientRect().height }
      };
    }
    return out;
  });
  console.log('SECTIONS:', JSON.stringify(data, null, 2));
  console.log('CONSOLE:', consoleMsgs.slice(-15).join('\n'));
  await browser.close();
})();
