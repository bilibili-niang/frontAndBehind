const puppeteer = require('/tmp/pup/node_modules/puppeteer');
(async () => {
  const browser = await puppeteer.launch({
    headless: 'new',
    executablePath: '/root/.cache/puppeteer/chrome/linux-151.0.7922.71/chrome-linux64/chrome',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  await page.goto('http://localhost:3300/pkg-admin/', { waitUntil: 'networkidle0' });
  await new Promise(r => setTimeout(r, 1500));

  const data = await page.evaluate(() => {
    const out = {};
    const sel = ['html', 'body', '#app', '.landing-page', '.landing-main', '.hero-section'];
    for (const s of sel) {
      const el = document.querySelector(s);
      if (!el) { out[s] = 'NOT FOUND'; continue; }
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      out[s] = {
        rect: { top: r.top, left: r.left, w: r.width, h: r.height },
        position: cs.position,
        overflow: cs.overflow,
        display: cs.display,
        height: cs.height,
        minHeight: cs.minHeight
      };
    }
    // 找所有 fixed/absolute 的祖先
    const lp = document.querySelector('.landing-page');
    if (lp) {
      const cs = getComputedStyle(lp);
      out['landing-page full style'] = {
        position: cs.position,
        top: cs.top, left: cs.left, right: cs.right, bottom: cs.bottom,
        inset: cs.inset,
        width: cs.width, height: cs.height,
        transform: cs.transform,
        willChange: cs.willChange
      };
    }
    return out;
  });
  console.log(JSON.stringify(data, null, 2));
  await browser.close();
})();
