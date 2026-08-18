const puppeteer = require('/tmp/pup/node_modules/puppeteer');

(async () => {
  const browser = await puppeteer.launch({
    headless: 'new',
    executablePath: '/root/.cache/puppeteer/chrome/linux-151.0.7922.71/chrome-linux64/chrome',
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
      '--no-zygote',
      '--font-render-hinting=none'
    ]
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });

  const url = 'http://localhost:3300/pkg-admin/';
  console.log('navigate', url);
  await page.goto(url, { waitUntil: 'networkidle0', timeout: 60000 });
  await new Promise((r) => setTimeout(r, 2500));

  // 关键:页面被锁了 overflow:hidden + html height:100%
  // 1) 解锁 html/body 滚动
  // 2) 注入 style tag 强制所有动画元素可见
  // 3) 调大 viewport
  await page.evaluate(() => {
    // 解锁滚动容器
    const html = document.documentElement;
    const body = document.body;
    html.style.cssText = 'overflow: auto !important; height: auto !important; overscroll-behavior: auto !important;';
    body.style.cssText = 'overflow: auto !important; height: auto !important;';

    // 注入样式：让所有动画元素立即显示
    const s = document.createElement('style');
    s.id = '__screenshot_helper__';
    s.textContent = `
      html, body { overflow: auto !important; height: auto !important; }
      #app { min-height: auto !important; height: auto !important; }
      [data-animate], [data-animate].animate-in,
      .feature-card, .feature-card__surface, .template-card, .template-card__info,
      .advantage-item, .stat-item,
      .bottom-reveal-section__item, .footer-section,
      .hero-section__visual, .hero-section__text,
      .templates-section__header, .templates-section__grid,
      .features-section__header, .features-section__grid,
      .advantages-section__header, .advantages-section__grid,
      .bottom-reveal-section__inner, .bottom-reveal-section__list,
      .footer-section__inner {
        opacity: 1 !important;
        transform: none !important;
      }
    `;
    document.head.appendChild(s);
  });
  await new Promise((r) => setTimeout(r, 600));

  // 真实文档高度
  const fullHeight = await page.evaluate(() => {
    const lp = document.querySelector('.landing-page');
    return lp ? Math.ceil(lp.getBoundingClientRect().height) : 3200;
  });
  console.log('full page height =', fullHeight);

  // 单张大图：用 clip 强制截全高
  await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });
  await new Promise((r) => setTimeout(r, 200));
  await page.screenshot({
    path: '/tmp/landing-full.png',
    clip: { x: 0, y: 0, width: 1280, height: fullHeight }
  });
  console.log('full saved (clip)', fullHeight);

  // 关键修复:用 elementHandle.screenshot 单独截每个 section(绕过 viewport 锁定)
  const sectionSelectors = [
    { sel: '.hero-section', name: '/tmp/section-hero.png' },
    { sel: '.features-section', name: '/tmp/section-features.png' },
    { sel: '.statistics-section', name: '/tmp/section-stats.png' },
    { sel: '.templates-section', name: '/tmp/section-templates.png' },
    { sel: '.advantages-section', name: '/tmp/section-advantages.png' },
    { sel: '.bottom-reveal-section', name: '/tmp/section-cta.png' },
    { sel: '.footer-section', name: '/tmp/section-footer.png' }
  ];
  for (const { sel, name } of sectionSelectors) {
    const handle = await page.$(sel);
    if (handle) {
      // 强制 inline style 覆盖任何 .footer-section[data-animate] 的 !important
      await handle.evaluate((el) => {
        el.style.setProperty('opacity', '1', 'important');
        el.style.setProperty('transform', 'none', 'important');
      });
      await handle.screenshot({ path: name });
      console.log('saved', sel, '->', name);
    } else {
      console.log('NOT FOUND', sel);
    }
  }

  await browser.close();
  console.log('done');
})();
