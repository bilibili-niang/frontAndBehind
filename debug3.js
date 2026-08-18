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
    const inner = f.querySelector('.footer-section__inner');
    const cs = getComputedStyle(inner);
    return {
      sectionRect: f.getBoundingClientRect(),
      innerHTML: f.innerHTML.slice(0, 1500),
      innerRect: inner?.getBoundingClientRect(),
      innerColor: cs.color,
      innerOpacity: cs.opacity,
      innerDisplay: cs.display,
      innerVisibility: cs.visibility,
      innerHeight: cs.height
    };
  });
  console.log(JSON.stringify(data, null, 2));
  await browser.close();
})();
