const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { chromium } = require('playwright');
const workbook = require('./workbook.cjs');

async function run() {
  const server = (await import('../scripts/serve.js')).server('/editorial-pipeline-analytics/');
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH || undefined});
  try {
    await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
    const base = process.argv.includes('--offline') ?
      require('node:url').pathToFileURL('dist/Editorial-Pipeline-Intelligence.html').href :
      'http://127.0.0.1:' + server.address().port + '/editorial-pipeline-analytics/';
    const context = await browser.newContext({viewport:{width:1440,height:1050},locale:'en-US',timezoneId:'America/Chicago'});
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    const errors = [], requests = [];
    let ready = false;
    page.on('pageerror',err=>errors.push(err.message));
    page.on('console',msg=>{ if(msg.type()==='error') errors.push(msg.text()); });
    page.on('websocket',()=>errors.push('WebSocket opened'));
    await context.route('**/*', route=>{
      const req = route.request();
      if (ready || !req.url().startsWith(base) || req.method() !== 'GET') {
        requests.push(req.resourceType());
        return route.abort();
      }
      return route.continue();
    });
    await page.goto(base);
    await page.getByText('Synthetic demo').waitFor();
    ready = true;
    const text = selector => page.locator(selector).first().innerText();
    const nav = name => page.getByRole('navigation').getByRole('button',{name,exact:true});
    const click = name => page.getByRole('button',{name,exact:true}).first().click();
    const label = name => page.getByLabel(name,{exact:true});
    const close = () => click('Close');
    const load = async (name,bytes,when = '2025-12-31') => {
      await click('Import data');
      await label('CSV or XLSX file').setInputFiles({name,mimeType:name.endsWith('csv')?'text/csv':'application/octet-stream',buffer:Buffer.from(bytes)});
      if (when) await label('Data as of').fill(when);
      await click('Load data');
      await page.waitForFunction(()=>!document.querySelector('dialog').open || document.querySelector('dialog .error').textContent !== 'Reading file locally…');
    };
    const checkError = async pattern => {
      await page.locator('dialog .error:not(:empty)').waitFor();
      assert.match(await text('dialog .error'),pattern);
      await close();
    };
    const capture = async (name,height) => {
      if (!process.argv.includes('--screenshots')) return;
      await fs.mkdir('screenshots',{recursive:true});
      await page.mouse.move(0,0);
      await page.screenshot({path:'screenshots/' + name + '.png',clip:{x:0,y:0,width:1440,height}});
    };
    assert.equal(await text('.stat strong'),'161');
    await capture('overview',1036);
    await label('Stage').selectOption('Awaiting reports');
    assert.equal(await text('.stat strong'),'53');
    await click('More filters (1)');
    await label('Age (months) >=').fill('99');
    await click('Apply filters');
    assert.match(await text('main'),/No manuscripts match/);
    await click('Reset');
    await page.locator('.stages .bar-row').first().click();
    assert.equal(await page.locator('dialog tbody tr').count(),4);
    await close();
    await click('View records');
    await click('Next');
    await label('Search records').fill('SIM-0001');
    assert.equal(await page.locator('dialog tbody tr').count(),1);
    const [download] = await Promise.all([page.waitForEvent('download'),click('Export CSV')]);
    assert.match(await fs.readFile(await download.path(),'utf8'),/Synthetic demo.*SIM-0001/);
    await close();
    console.log('PASS snapshot filters, empty subset, record drill, pagination, search and export');
    for (const [name,expect] of [['Aging','Revision deadlines'],['Workload','Recommendation approvers'],
      ['Peer review','Reports received by stage'],['Bottlenecks','Older backlog']]) {
      await nav(name).click();
      assert.ok((await text('main')).includes(expect));
    }
    await nav('Custom queries').click();
    await click('Age >= 6 by stage');
    assert.match(await text('.notice'),/19 of 161/);
    await label('View').selectOption('stacked');
    await page.locator('.segment').first().click();
    await close();
    await label('View').selectOption('age');
    assert.equal(await page.locator('.bar-row').count(),6);
    await click('Heatmap of editors by age');
    await page.locator('.matrix .cell').first().click();
    await close();
    await label('Analytical query').fill('historical stage durations');
    await click('Run query');
    assert.match(await text('.error'),/cannot be derived/);
    console.log('PASS aging, workload, peer review, flags, query rules and matrix drill');
    await nav('Decision times').click();
    assert.equal(await text('.stat strong'),'640');
    assert.match(await text('.readout'),/34.0%/);
    await capture('decisions',970);
    const before = await text('.history table');
    await label('Show rejection curve').uncheck();
    assert.equal(before,await text('.history table'));
    await label('Time origin').selectOption('assigned');
    assert.equal(await text('.stat strong'),'586');
    await label('Exclude desk decisions at assignment').uncheck();
    assert.equal(await text('.stat strong'),'624');
    await label('History editor').selectOption('Editor 01');
    assert.ok(Number(await text('.stat strong')) < 624);
    await page.locator('.history table .link').first().click();
    assert.match(await text('dialog'),/At risk on day/);
    await close();
    await page.locator('.date').click();
    await page.locator('dialog input[type=date]').fill('2020-01-01');
    await click('Apply date');
    assert.equal(await text('.stat strong'),'0');
    console.log('PASS cumulative incidence, origin, subgroup filters, rejection visibility, cutoff and risk sets');
    await page.setViewportSize({width:390,height:844});
    for (const name of ['Overview','Aging','Workload','Peer review','Bottlenecks','Decision times','Custom queries']) {
      await nav(name).click();
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),name + ' overflows on mobile');
    }
    await page.setViewportSize({width:1440,height:1050});
    console.log('PASS all seven views at phone width');
    await load('data.csv','id,submitted\nx,2025-01-01','');
    await checkError(/explicit observation date/);
    await load('data.csv','missing,submitted\na,2025-01-01');
    await checkError(/ID header/);
    await load('data.csv','id,submitted,stage,editor,task,task_start\n=3+3,2025-01-01,<img src=x onerror=alert(1)>,Test editor,Check,2025-02-01');
    assert.equal(await text('.stat strong'),'1');
    assert.equal(await page.locator('img').count(),0);
    assert.match(await text('main'),/<img src=x/);
    assert.ok(await nav('Decision times').isDisabled());
    await click('View records');
    const [csv] = await Promise.all([page.waitForEvent('download'),click('Export CSV')]);
    assert.match(await fs.readFile(await csv.path(),'utf8'),/,'=3\+3,/);
    await close();
    await nav('Custom queries').click();
    await label('Analytical query').fill('editor = Test editor');
    await click('Run query');
    assert.match(await text('main'),/1 of 1/);
    await load('events.csv',await fs.readFile('data/synthetic/history.csv'));
    assert.equal(await text('.stat strong'),'640');
    assert.ok(await nav('Overview').isEnabled());
    assert.match(await text('#tools'),/Synthetic import/);
    console.log('PASS required date, invalid header, inert markup, CSV safety, local queries and separate stores');
    for (const [mode,pattern] of [['formula',/Formula/],['1904',/1900/],['multiple',/Multiple/],['doctype',/unsupported/],['external',/external/]]) {
      await load('data.xlsx',workbook(mode));
      await checkError(pattern);
    }
    await load('data.xlsx',workbook());
    await page.locator('.bar-label').filter({hasText:'Test stage'}).waitFor();
    assert.equal(await text('.stat strong'),'1');
    await click('View records');
    assert.match(await text('dialog'),/2025-01-01/);
    await close();
    await click('Reset demo');
    assert.equal(await text('.stat strong'),'161');
    assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
    assert.deepEqual(await context.cookies(),[]);
    assert.deepEqual(await page.evaluate(()=>indexedDB.databases()),[]);
    assert.deepEqual(errors,[]);
    assert.deepEqual(requests,[]);
    console.log('PASS XLSX parsing and guardrails, demo reset, no browser storage writes or post-load requests');
    console.log('Browser',browser.version(),'Playwright',require('playwright/package.json').version);
  } finally { await browser.close(); server.close(); }
}
run().catch(err=>{ console.error(err);process.exitCode=1; });
