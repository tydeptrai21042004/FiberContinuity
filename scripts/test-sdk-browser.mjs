/** Independent production-bundle smoke tests; synthetic records ONLY. */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { resolve, extname, sep, join } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
const password = 'synthetic-test-password-2026';
const temp = await mkdtemp(join(tmpdir(), 'fc-browser-test-'));
const types = {'.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.svg':'image/svg+xml'};
const cases = [
  {name:'vanilla-typescript', password:'Password', backup:'Create and download backup', validate:'Validate', restore:'Confirm restore', pass:'Preflight passed. Confirm restore.', blocked:'Operation blocked or failed.', result:/"overall":\s*"healthy"/},
  {name:'react-fiber-dapp', password:'Archive password', backup:'Create backup', download:'Download archive', validate:'Validate target', restore:'Confirm restore', pass:'Preflight passed. Confirm restore explicitly.', blocked:'Operation blocked or failed. No success is claimed; consult the host recovery procedure.', result:/Recovery result: healthy\./}
];
const browser = await chromium.launch({headless:true, ...(process.env.FC_CHROMIUM_EXECUTABLE ? {executablePath:process.env.FC_CHROMIUM_EXECUTABLE} : {})});
try {
  for (const example of cases) {
    const root = resolve('examples', example.name, 'dist');
    const server = createServer(async (req,res)=>{
      try {
        const path = resolve(root, '.'+decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
        const file = path === root ? join(root,'index.html') : path;
        if (!file.startsWith(root+sep)) {res.writeHead(403).end();return;}
        const data = await readFile(file);
        res.writeHead(200, {'content-type':types[extname(file)]||'application/octet-stream'}).end(data);
      } catch {res.writeHead(404).end();}
    });
    await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok);});
    const url = `http://127.0.0.1:${server.address().port}`;
    const source = await browser.newContext({acceptDownloads:true});
    let target;
    try {
      const page = await source.newPage();
      await page.goto(url);
      await page.getByLabel(example.password,{exact:true}).fill(password);
      if (example.download) {
        await page.getByRole('button',{name:example.backup,exact:true}).click();
      }
      const downloaded = page.waitForEvent('download');
      await page.getByRole('button',{name:example.download||example.backup,exact:true}).click();
      const archive = join(temp,example.name+'.fcr.json');
      await (await downloaded).saveAs(archive);
      await source.close();
      target = await browser.newContext();
      const restored = await target.newPage();
      await restored.goto(url);
      await restored.locator('input[type=file]').setInputFiles(archive);
      const validate = restored.getByRole('button',{name:example.validate,exact:true});
      const restore = restored.getByRole('button',{name:example.restore,exact:true});
      const status = example.download ? restored.locator('section [role=status]') : restored.getByRole('status');
      await restored.getByLabel(example.password,{exact:true}).fill(password);
      await validate.click();
      await status.filter({hasText:/Preflight blocked\./}).waitFor();
      assert.equal(await restore.isDisabled(),true,'Occupied target must not enable restore');
      restored.once('dialog',dialog=>dialog.accept());
      await restored.getByRole('button',{name:'Simulate loss',exact:true}).click();
      await restored.getByLabel(example.password,{exact:true}).fill('incorrect-password');
      await validate.click();
      await status.filter({hasText:example.blocked}).waitFor();
      assert.equal(await restore.isDisabled(),true,'Wrong password must not enable restore');
      await restored.getByLabel(example.password,{exact:true}).fill(password);
      await validate.click();
      await status.filter({hasText:example.pass}).waitFor();
      await restore.click();
      await status.filter({hasText:example.result}).waitFor();
      console.log(`PASS ${example.name}: built package, download/import across isolated contexts, occupied target, wrong password, synthetic recovery`);
    } finally {
      await source.close().catch(()=>{});
      await target?.close();
      await new Promise(ok=>server.close(ok));
    }
  }
} finally {await browser.close();await rm(temp,{recursive:true,force:true});}
