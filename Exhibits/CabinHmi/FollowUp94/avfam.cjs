const { chromium } = require('/tmp/pzshim/node_modules/playwright');
(async () => {
  const browser = await chromium.launch({ executablePath: '/tmp/chromium', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  await page.goto('http://localhost:8097/Experimental/CabinHmi/Avenue/Avenue.html', { waitUntil: 'load', timeout: 60000 });
  await page.waitForTimeout(4200);
  await page.evaluate(() => {
    HmiCondition.Unlock();
    const F = HmiCondition.Finish, Fam = HmiCondition.Family;
    F[Fam.Plastic].color.set('#00ff44');
    F[Fam.Default].color.set('#2255ff');
    F[Fam.Trim].color.set('#ffe600');
  });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: '/tmp/avfam.png' });
  await browser.close();
})();
