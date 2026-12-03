const { chromium } = require('/tmp/pzshim/node_modules/playwright');
(async () => {
  const browser = await chromium.launch({ executablePath: '/tmp/chromium', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  page.on('pageerror', e => console.log('PAGEERROR:', e.message.slice(0,300)));
  await page.goto('http://localhost:8097/Experimental/CabinHmi/Avenue/Avenue.html', { waitUntil: 'load', timeout: 60000 });
  await page.waitForTimeout(3500);
  await page.evaluate(() => { HmiCondition.Unlock(); HmiCondition.OpenApp('Games'); });
  await page.waitForTimeout(1200);
  await page.evaluate(() => document.querySelector('#PlayValet').click());
  await page.waitForTimeout(700);
  await page.keyboard.down('w');
  await page.waitForTimeout(1300);
  await page.keyboard.up('w');
  await page.keyboard.down('d');
  await page.waitForTimeout(500);
  await page.keyboard.up('d');
  await page.waitForTimeout(300);
  await page.screenshot({ path: '/tmp/avvalet.png' });
  console.log('valet:', await page.evaluate(() => ({ Time: document.querySelector('#ValetTime').textContent })));
  // Feed now
  await page.evaluate(() => { HmiCondition.GoHome(); HmiCondition.OpenApp('Feed'); });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: '/tmp/avfeed2.png' });
  // Reader overlay
  await page.evaluate(() => document.querySelector('.FeedCard').click());
  await page.waitForTimeout(600);
  await page.screenshot({ path: '/tmp/avreader.png' });
  // Light theme
  await page.evaluate(() => { document.querySelector('.CloseReader').click(); HmiCondition.GoHome(); HmiCondition.OpenApp('Settings'); });
  await page.waitForTimeout(1000);
  await page.evaluate(() => document.querySelector('#SetTheme [data-pill="Light"]').click());
  await page.waitForTimeout(900);
  await page.screenshot({ path: '/tmp/avlight.png' });
  await page.evaluate(() => HmiCondition.GoHome());
  await page.waitForTimeout(900);
  await page.screenshot({ path: '/tmp/avlight-home.png' });
  await page.evaluate(() => document.querySelector('#Display') && HmiCondition.OpenApp('Settings'));
  await page.waitForTimeout(800);
  await page.evaluate(() => document.querySelector('#SetTheme [data-pill="Dark"]').click());
  // Saver
  await page.evaluate(() => { HmiCondition.GoHome(); HmiCondition.Saver(); });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: '/tmp/avsaver.png' });
  await browser.close();
})();
