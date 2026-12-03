const { chromium } = require('/tmp/pzshim/node_modules/playwright');
(async () => {
  const browser = await chromium.launch({ executablePath: '/tmp/chromium', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  page.on('pageerror', e => console.log('PAGEERROR:', e.message.slice(0,200)));
  await page.goto('http://localhost:8097/Experimental/CabinHmi/Avenue/Avenue.html', { waitUntil: 'load', timeout: 60000 });
  await page.waitForTimeout(3800);
  await page.evaluate(() => { HmiCondition.Unlock(); HmiCondition.OpenApp('Configurator'); });
  await page.waitForTimeout(1400);
  await page.evaluate(() => document.querySelector('.CfgRail [data-tab=Lights]').click());
  await page.waitForTimeout(2600);
  await page.evaluate(() => document.querySelector('#CfgBeams [data-pill="Low"]').click());
  await page.waitForTimeout(1000);
  await page.screenshot({ path: '/tmp/avenue-exhibits/10-Lights.png' });
  console.log(await page.evaluate(() => JSON.stringify({ Beam: HmiCondition.Lamps.State.Beam, Beams: Object.keys(HmiCondition.Lamps.Beams()).filter(K => HmiCondition.Lamps.Beams()[K]) })));
  await browser.close();
})();
