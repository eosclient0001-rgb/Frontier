const { chromium } = require("/tmp/pzshim/node_modules/playwright");
const Apps = ["Horizon","Drive","Lights","Climate","Rest","Media","Navigate","Tyres","Powertrain","Settings"];
(async () => {
  const B = await chromium.launch({ executablePath: "/tmp/chromium", args: ["--no-sandbox", "--use-gl=swiftshader","--enable-unsafe-swiftshader"] });
  const P = await B.newPage({ viewport: { width: 1600, height: 900 } });
  const E=[]; P.on("pageerror",(e)=>E.push(e.message));
  await P.goto("http://127.0.0.1:8097/Experimental/CabinHmi/Afterglow/Afterglow.html"); await P.waitForTimeout(9000);
  await P.screenshot({ path: "/tmp/hmi/Afterglow-Home.png" });
  await P.evaluate(()=>window.HmiCondition.Launcher.ShowTray(true)); await P.waitForTimeout(900);
  await P.screenshot({ path: "/tmp/hmi/Afterglow-Tray.png" });
  await P.evaluate(()=>window.HmiCondition.Launcher.ShowTray(false)); await P.waitForTimeout(600);
  for (const M of Apps) { await P.evaluate((M)=>window.HmiCondition.OpenMenu(M), M); await P.waitForTimeout(1400); await P.screenshot({ path: `/tmp/hmi/Afterglow-${M}.png` }); }
  await P.evaluate(()=>window.HmiCondition.Launcher.ToggleRecents()); await P.waitForTimeout(800);
  await P.screenshot({ path: "/tmp/hmi/Afterglow-Recents.png" });
  console.log("ERRORS:", E.join(" | ") || "none");
  await B.close();
})();
