const { chromium } = require('/tmp/pzshim/node_modules/playwright');
(async () => {
  const browser = await chromium.launch({ executablePath: '/tmp/chromium', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  page.on('pageerror', e => console.log('PAGEERROR:', e.message.slice(0,200)));
  await page.goto('http://localhost:8097/Experimental/CabinHmi/Avenue/Avenue.html', { waitUntil: 'load', timeout: 60000 });
  await page.waitForTimeout(3800);
  await page.evaluate(() => HmiCondition.Unlock());
  await page.waitForTimeout(700);
  for (const App of ['Configurator', 'Paint', 'Messages', 'Navigate']) { await page.evaluate(Id => HmiCondition.OpenApp(Id), App); await page.waitForTimeout(350); }
  await page.evaluate(() => HmiCondition.GoHome()); await page.waitForTimeout(300);
  await page.evaluate(() => HmiCondition.ShowRecents()); await page.waitForTimeout(600);
  await page.screenshot({ path: '/tmp/avenue-exhibits/21-Recents.png', timeout: 60000 });
  await page.evaluate(() => HmiCondition.Back()); await page.waitForTimeout(300);
  await page.evaluate(() => HmiCondition.Saver()); await page.waitForTimeout(1500);
  await page.screenshot({ path: '/tmp/avenue-exhibits/22-Daydream.png', timeout: 60000 });
  await page.evaluate(() => { HmiCondition.GoHome(); HmiCondition.OpenApp('Settings'); }); await page.waitForTimeout(700);
  await page.evaluate(() => document.querySelector('#SetTheme [data-pill="Light"]').click());
  await page.evaluate(() => HmiCondition.GoHome()); await page.waitForTimeout(800);
  await page.screenshot({ path: '/tmp/avenue-exhibits/23-LightHome.png', timeout: 60000 });
  await browser.close();
})();
