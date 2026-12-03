/* AVENUE (Prototype D) — exhibit captures.
   Serves the 1600×900 panel through every screen of the Android-for-vehicles shell:
   lock, home, drawer, control centre, recents, all apps, x-ray stage views, saver, light theme.
   Usage: node avenue-capture.cjs <OutDir>   (needs the CabinHmi server on :8097) */
const { chromium } = require('/tmp/pzshim/node_modules/playwright');
const OUT = process.argv[2] || '/tmp/avenue-exhibits';
(async () => {
    const browser = await chromium.launch({ executablePath: '/tmp/chromium', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
    const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
    const errors = [];
    page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message.slice(0, 200)));
    page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text().slice(0, 200)); });
    await page.goto('http://localhost:8097/Experimental/CabinHmi/Avenue/Avenue.html', { waitUntil: 'load', timeout: 60000 });
    await page.waitForTimeout(4500);
    const Shot = (Name) => page.screenshot({ path: `${OUT}/${Name}.png` });

    await Shot('01-Lock');
    await page.keyboard.press('Space'); await page.waitForTimeout(1300);
    await Shot('02-Home');
    await page.evaluate(() => HmiCondition.ShowDrawer()); await page.waitForTimeout(700);
    await Shot('03-Drawer');
    await page.evaluate(() => { const Box = document.querySelector('.DrawerSearch input'); Box.value = 'conf'; Box.dispatchEvent(new Event('input', { bubbles: true })); }); await page.waitForTimeout(400);
    await Shot('04-DrawerSearch');
    await page.evaluate(() => { const Box = document.querySelector('.DrawerSearch input'); Box.value = ''; Box.dispatchEvent(new Event('input', { bubbles: true })); HmiCondition.Back(); HmiCondition.ShowShade(); }); await page.waitForTimeout(700);
    await Shot('05-ControlCentre');
    await page.evaluate(() => HmiCondition.Back());

    // Configurator: overview inclinometer, then a pose; chassis x-ray; tyres.
    await page.evaluate(() => HmiCondition.OpenApp('Configurator')); await page.waitForTimeout(2400);
    await Shot('06-ConfiguratorOverview');
    await page.evaluate(() => document.querySelector('#IncPose [data-pose="-8,0"]').click()); await page.waitForTimeout(1800);
    await Shot('07-ConfiguratorClimb');
    await page.evaluate(() => document.querySelector('.CfgRail [data-tab=Chassis]').click()); await page.waitForTimeout(2600);
    await Shot('08-ChassisXray');
    await page.evaluate(() => document.querySelector('.CfgRail [data-tab=Tyres]').click()); await page.waitForTimeout(1500);
    await Shot('09-Tyres');
    await page.evaluate(() => document.querySelector('.CfgRail [data-tab=Lights]').click()); await page.waitForTimeout(1400);
    await page.evaluate(() => document.querySelector('#CfgBeams [data-pill="Low"]').click()); await page.waitForTimeout(900);
    await Shot('10-Lights');

    await page.evaluate(() => { HmiCondition.GoHome(); HmiCondition.OpenApp('Paint'); }); await page.waitForTimeout(2300);
    await page.evaluate(() => document.querySelectorAll('.Swatch')[4].click()); await page.waitForTimeout(900);
    await Shot('11-PaintEmber');

    await page.evaluate(() => { HmiCondition.GoHome(); HmiCondition.OpenApp('Navigate'); }); await page.waitForTimeout(1500);
    await Shot('12-Navigation');

    await page.evaluate(() => { HmiCondition.GoHome(); HmiCondition.OpenApp('Feed'); }); await page.waitForTimeout(1200);
    await Shot('13-Feed');
    await page.evaluate(() => document.querySelector('.FeedCard').click()); await page.waitForTimeout(700);
    await Shot('14-FeedReader');
    await page.evaluate(() => document.querySelector('.CloseReader').click());

    await page.evaluate(() => { HmiCondition.GoHome(); HmiCondition.OpenApp('Messages'); }); await page.waitForTimeout(1200);
    await Shot('15-Messages');

    await page.evaluate(() => { HmiCondition.GoHome(); HmiCondition.OpenApp('Store'); }); await page.waitForTimeout(1100);
    await Shot('16-PlayStore');
    await page.evaluate(() => document.querySelector('.StoreRow .Install').click()); await page.waitForTimeout(3200);
    await Shot('17-PlayStoreInstalled');

    await page.evaluate(() => { HmiCondition.GoHome(); HmiCondition.OpenApp('Games'); }); await page.waitForTimeout(1100);
    await Shot('18-GameCentre');
    await page.evaluate(() => document.querySelector('#PlayValet').click()); await page.waitForTimeout(600);
    await page.keyboard.down('w'); await page.waitForTimeout(1200); await page.keyboard.up('w');
    await page.keyboard.down('d'); await page.waitForTimeout(450); await page.keyboard.up('d');
    await Shot('19-Valet');

    await page.evaluate(() => { HmiCondition.GoHome(); HmiCondition.OpenApp('Settings'); }); await page.waitForTimeout(1100);
    await Shot('20-Settings');

    await page.evaluate(() => HmiCondition.GoHome()); await page.waitForTimeout(400);
    await page.evaluate(() => HmiCondition.ShowRecents()); await page.waitForTimeout(700);
    await Shot('21-Recents');
    await page.evaluate(() => HmiCondition.Back()); await page.waitForTimeout(400);
    await page.evaluate(() => HmiCondition.Saver()); await page.waitForTimeout(1800);
    await Shot('22-Daydream');
    await page.evaluate(() => HmiCondition.GoHome()); await page.waitForTimeout(500);

    // Light theme home.
    await page.evaluate(() => { HmiCondition.OpenApp('Settings'); }); await page.waitForTimeout(900);
    await page.evaluate(() => document.querySelector('#SetTheme [data-pill="Light"]').click());
    await page.evaluate(() => HmiCondition.GoHome()); await page.waitForTimeout(900);
    await Shot('23-LightHome');
    await page.evaluate(() => { HmiCondition.OpenApp('Settings'); }); await page.waitForTimeout(800);
    await page.evaluate(() => document.querySelector('#SetTheme [data-pill="Dark"]').click());

    console.log('ERRORS(' + errors.length + ')'); errors.forEach(e => console.log('  ' + e));
    await browser.close();
})();
