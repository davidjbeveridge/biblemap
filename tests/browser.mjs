import {chromium,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const base=process.env.BIBLEMAP_URL||'http://127.0.0.1:5173';
await fs.mkdir('test-results',{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const report={url:base,checks:[],timings:{}};
const check=s=>{report.checks.push(s);console.log('PASS',s)};
try {
 const context=await browser.newContext({viewport:{width:1440,height:1040},reducedMotion:'reduce'});
 const headers=await fs.readFile('public/_headers','utf8');
 const csp=headers.match(/Content-Security-Policy: (.+)/)[1];
 await context.route(base+'/',async route=>{const response=await route.fetch();await route.fulfill({response,headers:{...response.headers(),'content-security-policy':csp}})});
 const page=await context.newPage(),errors=[],requests=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push(r.url()));
 const settled=async()=>{await expect(page.locator('#map-summary')).toContainText('nodes');await expect(page.locator('#cy')).not.toHaveAttribute('aria-busy','true');};
 const go=async(query,title)=>{await page.locator('#find').fill(query);await page.locator('#find').press('Enter');await expect(page.locator('#map-title')).toHaveText(title);await settled()};
 const act=a=>page.locator(`[data-act="${a}"]`).first();
 let start=performance.now();await page.goto(base);await settled();await expect(page.locator('.token').first()).toBeVisible();report.timings.initialMs=Math.round(performance.now()-start);
 await expect(page.locator('#map-title')).toHaveText('Revelation 1:7');
 await page.screenshot({path:'test-results/desktop.png',fullPage:true});check('Initial real worker, Greek corpus and rendered graph');
 // Locate the real rendered node through the graph library, then exercise a pointer click.
 const position=await page.locator('#cy').evaluate(el=>{const cy=el._cyreg.cy;const n=cy.nodes().filter(n=>n.id().startsWith('lxx:'))[0];return {id:n.id(),label:n.data('label'),...n.renderedPosition()}});
 await page.locator('#cy').click({position:{x:position.x,y:position.y}});
 await expect(page.locator('#panel-body h3')).toHaveText(position.label);
 await expect(page.locator('#map-title')).toHaveText('Revelation 1:7');check('Canvas cross-testament selection preserves starting map');
 await act('list').focus();await page.keyboard.press('Enter');await page.locator('#graph-list [data-act="edge"]').first().focus();await page.keyboard.press('Enter');await expect(page.locator('#panel-body')).toContainText('Why connected?');await expect(page.locator('#panel-body')).toContainText('Source record');await act('map').click();check('Accessible list and attributed connection evidence');
 await go('John 1:1','John 1:1');await page.locator('.token').filter({hasText:/^λόγος$/}).first().click();
 await expect(page.locator('#panel-body')).toContainText('Contextual gloss · Berean');await expect(page.locator('#panel-body')).toContainText('Alternate rendering · Cherith');await expect(page.locator('.occurrence').first()).toBeVisible();
 const before=await page.locator('.occurrence').first().innerText();await page.locator('[data-act="page-word"][data-offset="12"]').click();await expect(page.locator('.occurrence').first()).not.toHaveText(before);
 await page.locator('.occurrence').first().click();await expect(page.locator('#panel-body')).toContainText('In this passage');check('Contextual word meaning, lexical range and paginated occurrence comparison');
 await go('Genesis 1:12','Genesis 1:12');await page.getByText('Printed Greek transcription',{exact:true}).click();await expect(page.locator('.transcription p').first()).toBeVisible();check('Printed OT transcription remains distinct from analyzed tokens');
 await go('Genesis 1:1','Genesis 1:1');await page.locator('.token').first().click();await expect(page.locator('#panel-body')).toContainText('Linked English segment');
 if(await page.locator('[data-act="word-sense"]').count()){await act('word-sense').click();await expect(page.locator('#panel-body')).toContainText('same draft source sense')}
 await act('filters').click();await page.locator('#testament').selectOption('NT');await page.locator('#relations').selectOption('lexical');await page.locator('#limit').fill('12');await page.getByRole('button',{name:'Apply filters'}).click();await settled();await expect(page.locator('#panel-body')).toContainText('New Testament');
 await act('list').click();assert.equal(await page.locator('#graph-list [data-act="node"][data-id^="lxx:"]:not([data-id="lxx:gen.1.1"])').count(),0);await act('map').click();check('Live scope filters update graph and word occurrence scope');
 await act('lens-tab').click();await page.locator('#lens-name').fill('Browser verified lens');await page.locator('#lens-question').fill('Does λόγος carry the same meaning? <literal>');await page.locator('#lens-assumptions').fill('Shared spelling does not establish shared sense.');await act('save').click();await expect(page.locator('#notice')).toContainText('Saved');
 const downloadEvent=page.waitForEvent('download');await act('export').click();const download=await downloadEvent;await download.saveAs('test-results/lens.json');const lens=JSON.parse(await fs.readFile('test-results/lens.json','utf8'));assert.equal(lens.filters.testament,'NT');assert.equal(lens.question,'Does λόγος carry the same meaning? <literal>');
 await act('compare').click();await expect(page.locator('#dialog-body')).toContainText('Visible evidence');await page.keyboard.press('Escape');
 await page.reload();await settled();await act('library').click();await page.getByRole('button',{name:'Browser verified lens Open'}).click();await settled();await act('lens-tab').click();await expect(page.locator('#lens-question')).toHaveValue(lens.question);
 await page.locator('#import-file').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{bad')});await expect(page.locator('#notice')).toContainText('Import failed');await expect(page.locator('#lens-question')).toHaveValue(lens.question);
 await page.locator('#import-file').setInputFiles('test-results/lens.json');await expect(page.locator('#notice')).toContainText('Imported');await expect(page.locator('#lens-question')).toHaveValue(lens.question);check('Lens edits, comparison, persistent save, JSON export/import and malformed import recovery');
 await act('sources').click();await expect(page.locator('#dialog-body')).toContainText('625,667');await expect(page.locator('#dialog-body')).toContainText('Missing source entries');await page.keyboard.press('Escape');
 await act('filters').click();await act('reset-filters').click();await page.getByRole('button',{name:'Apply filters'}).click();await settled();await act('overview').click();await expect(page.locator('#map-title')).toHaveText('Corpus overview');await settled();check('Source coverage and corpus overview');
 const cdp=await context.newCDPSession(page);const heap=async()=>{await cdp.send('HeapProfiler.collectGarbage');return (await cdp.send('Runtime.getHeapUsage')).usedSize};
 await go('John 1:1','John 1:1');await go('Revelation 1:7','Revelation 1:7');const firstHeap=await heap();
 for(let i=0;i<6;i++){await go('John 1:1','John 1:1');await go('Revelation 1:7','Revelation 1:7')}
 const lastHeap=await heap();report.mainThreadHeapBytes={before:firstHeap,after:lastHeap,growth:lastHeap-firstHeap};assert.ok(lastHeap-firstHeap<20*1024*1024,'Unexpected main-thread heap growth');check('Repeated navigation settles on latest selection; bounded main-thread heap sample');
 await page.locator('#find').fill('ἀρχή');await page.locator('#find').press('Enter');await expect(page.locator('#results')).toBeVisible();await expect(page.locator('#results')).toContainText('ἀρχή');await page.keyboard.press('Escape');
 await page.locator('h1').click();await page.keyboard.press('/');await expect(page.locator('#find')).toBeFocused();check('Decomposed Greek search and keyboard search shortcut');
 await expect(page.locator('#notice')).toBeHidden({timeout:11000});await page.locator('#find').fill('');await page.setViewportSize({width:390,height:844});await page.locator('h1').click();await expect.poll(()=>page.locator('#cy').evaluate(el=>{const cy=el._cyreg.cy;return Math.min(...cy.nodes().map(n=>parseFloat(n.style('font-size'))*cy.zoom()))})).toBeGreaterThanOrEqual(11);await page.screenshot({path:'test-results/mobile.png',fullPage:true});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Mobile horizontal overflow');
 await act('list').click();await page.locator('#graph-list [data-act="node"]').first().click();await expect(page.locator('#panel')).toHaveClass(/sheet-open/);await act('panel-close').click();await act('map').click();check('390px mobile layout and collapsible passage inspector');
 const failing=await browser.newContext();let once=true;await failing.route('**/data/manifest.json',async route=>{if(once){once=false;await route.fulfill({status:503,body:'Temporary failure'})}else await route.continue()});const recovery=await failing.newPage();await recovery.goto(base);await expect(recovery.locator('#map-summary')).toHaveText('Data unavailable');await recovery.getByRole('button',{name:'Retry loading'}).click();await expect(recovery.locator('#map-summary')).toContainText('nodes');await failing.close();check('Static-data failure displays a recoverable retry');
 assert.deepEqual(errors,[]);assert.ok(requests.every(u=>u.startsWith(base)||u.startsWith('data:')||u.startsWith('blob:')),'Unexpected external request');report.requests=requests.length;check('No uncaught page errors or external service requests');
 await fs.writeFile('test-results/browser.json',JSON.stringify(report,null,2)+'\n');
} finally {await browser.close()}
