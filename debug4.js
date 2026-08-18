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
  await new Promise(r => setTimeout(r, 2000));

  const data = await page.evaluate(() => {
    const f = document.querySelector('.footer-section');
    if (!f) return 'NOT FOUND';
    const r = f.getBoundingClientRect();
    const cs = getComputedStyle(f);
    const lp = document.querySelector('.landing-page');
    const lpRect = lp.getBoundingClientRect();
    return {
      footerTop: r.top, footerLeft: r.left, footerW: r.width, footerH: r.height,
      footerBg: cs.backgroundColor, footerColor: cs.color, footerPadding: cs.padding,
      footerMinH: cs.minHeight, footerHeight: cs.height,
      lpH: lpRect.height,
      // 所有 footer 内部子元素位置
      children: Array.from(f.querySelectorAll('*')).slice(0, 15).map((el) => {
        const er = el.getBoundingClientRect();
        const ecs = getComputedStyle(el);
        return { tag: el.tagName, cls: el.className.toString().slice(0, 40), top: Math.round(er.top), h: Math.round(er.height), w: Math.round(er.width), color: ecs.color, op: ecs.opacity };
      })
    };
  });
  console.log(JSON.stringify(data, null, 2));
  await browser.close();
})();
