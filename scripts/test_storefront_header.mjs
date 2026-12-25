import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const root = new URL('../', import.meta.url);
const pageSource = await readFile(new URL('index.html', root));
const gif = await readFile(new URL('diamondlux-tab.gif', root));
assert.equal(gif.subarray(0, 3).toString(), 'GIF');
// Count real GIF image descriptors, skipping color tables and encoded data blocks.
function imageFrameCount(bytes) {
 let cursor=13,count=0;
 if(bytes[10]&128)cursor+=3*(2**((bytes[10]&7)+1));
 const skipBlocks=()=>{let n;while((n=bytes[cursor++])>0)cursor+=n};
 while(cursor<bytes.length){
  const marker=bytes[cursor++];
  if(marker===0x3b)break;
  if(marker===0x21){cursor++;skipBlocks();continue;}
  if(marker!==0x2c)throw new Error('Unexpected GIF block');
  cursor+=8;const flags=bytes[cursor++];
  if(flags&128)cursor+=3*(2**((flags&7)+1));
  cursor++;skipBlocks();count++;
 }
 return count;
}
assert(imageFrameCount(gif)>1,'DiamondLux mark must remain animated');
const server = http.createServer((req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  if (path === '/') { res.setHeader('content-type', 'text/html'); res.end(pageSource); }
  else if (path === '/diamondlux-tab.gif') { res.setHeader('content-type', 'image/gif'); res.end(gif); }
  else { res.statusCode = 404; res.end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + server.address().port;
const fakeSDK = `(() => {
 let identity = null;
 const b=document.getElementById('diamondIdButton');
 window.fixtureSignInClicks=0;
 const dispatch=()=>window.dispatchEvent(new CustomEvent('diamond:authenticated'));
 window.setFixtureIdentity=value=>{identity=value;document.getElementById('diamondIdStatus').textContent='Connected as @'+value.diamondId+'. Verify your DIAMOND account to enable member features.';dispatch()};
 window.DiamondIdentity={getIdentity:()=>identity,isSignedIn:()=>!!identity,
 signIn:()=>window.fixtureSignInClicks++,
 signOut:()=>{identity=null;window.dispatchEvent(new CustomEvent('diamond:signedout'))}};
 b.addEventListener('click',()=>window.DiamondIdentity.signIn());
})();`;
const pixel = '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="#a87569"/></svg>';
const browser = await chromium.launch({headless:true,...(process.env.LUX_TEST_CHROMIUM?{executablePath:process.env.LUX_TEST_CHROMIUM,args:["--disable-gpu"]}:{})});
try {
  for (const width of [320,390,1280]) {
    const ctx=await browser.newContext({viewport:{width,height:800}});
    await ctx.route("**/*",route=>route.request().url().startsWith(origin+"/")?route.continue():route.abort());
    await ctx.route('https://diamondcloud.pages.dev/diamond-identity.js*', route=>route.fulfill({contentType:'application/javascript',body:fakeSDK}));
    await ctx.route('https://diamondchat.pages.dev/diamond-gif-fit.css*', route=>route.fulfill({contentType:'text/css',body:''}));
    await ctx.route('https://images.pexels.com/**',route=>route.fulfill({contentType:'image/svg+xml',body:pixel}));
    await ctx.route('https://images.example.test/avatar.svg',route=>route.fulfill({contentType:'image/svg+xml',body:pixel}));
    await ctx.route('https://images.example.test/broken.svg',route=>route.fulfill({status:404}));
    const page=await ctx.newPage();
    const errors=[];page.on('pageerror', error=>errors.push(error.message));
    await page.goto(origin);
    const button=page.locator('#accountButton'),menu=page.locator('#accountMenu');
    assert(await button.isVisible());
    assert(!(await menu.isVisible()));
    assert(!(await page.locator('#diamondIdButton').isVisible()));
    assert(!(await page.locator('#openBag').isVisible()));
    await page.locator('.lux-crystal img').evaluate(img=>img.decode());
    const sizes=await page.evaluate(()=>{const pick=s=>{const r=document.querySelector(s).getBoundingClientRect();return {left:r.left,right:r.right,width:r.width,height:r.height}};return {profile:pick('#accountButton'),brand:pick('.header-brand'),logo:pick('.lux-crystal img'),count:document.querySelector('.lux-crystal img').naturalWidth}});
    assert(sizes.profile.width>=48 && sizes.profile.height>=48);
    assert(sizes.logo.width>=40 && sizes.count>0);
    const filter=await page.locator('.lux-crystal img').evaluate(el=>getComputedStyle(el).filter);
    assert(filter.includes('saturate(0.52)')&&filter.includes('contrast(1.02)')&&filter.includes('brightness(1.2)'), 'Soft rose-gold detail filter absent: '+filter);
    assert(sizes.brand.right<=sizes.profile.left && sizes.profile.right<=width);
    await button.click();
    assert(await menu.isVisible());assert.equal(await button.getAttribute('aria-expanded'),'true');
    assert(await page.locator('#diamondIdButton').isVisible());
    assert(await page.locator('#openBag').isVisible());
    const m=await menu.boundingBox();assert(m.x>=0 && m.x+m.width<=width && m.width>=250);
    await page.keyboard.press('Escape');
    assert(!(await menu.isVisible()));assert.equal(await page.evaluate(()=>document.activeElement.id),'accountButton');
    await button.click();
    if (width>620) { await page.locator('.header-actions > a').first().click(); assert.equal(new URL(page.url()).hash,''); }
    else await page.locator('#accountScreen').click({position:{x:8,y:200}});
    assert(!(await menu.isVisible()));
    await page.locator('[data-id="suit"] select').selectOption('M');
    await page.locator('[data-add="suit"]').click();
    await page.locator('#closeBag').click();
    await page.evaluate(()=>window.scrollTo(0,0));
    await button.click();assert.equal(await page.locator('#bagCount').innerText(),'1');
    await page.locator('#openBag').click();
    assert(!(await menu.isVisible()));assert(await page.locator('#bagBackdrop').isVisible());
    assert((await page.locator('#bagContent').innerText()).includes('Signature Suit'));assert((await page.locator('#bagContent').innerText()).includes('Size: M'));
    await page.locator('#closeBag').click();
    assert(!(await page.locator('#bagBackdrop').isVisible()));
    assert.equal(await page.evaluate(()=>document.activeElement.id),'accountButton');
    await page.reload();
    await button.click();assert.equal(await page.locator('#bagCount').innerText(),'1');
    await page.locator('#diamondIdButton').click();assert.equal(await page.evaluate(()=>window.fixtureSignInClicks),1);
    await page.evaluate(()=>window.setFixtureIdentity({diamondId:'fixture',name:'Fixture Member',picture:'https://images.example.test/avatar.svg',expiresAt:Date.now()+60000}));
    await page.locator('#profilePhoto').waitFor({state:'visible'});
    assert(!(await page.locator('#profileGuestIcon').isVisible()));
    assert.equal(await page.locator('#accountName').innerText(),'Fixture Member');
    assert.equal(await page.locator('#accountHandle').innerText(),'fixture@Diamond.com');
    assert.match(await page.locator('#diamondIdStatus').innerText(),/^Connected as fixture@Diamond\.com\. Verify/);
    assert.equal(await page.evaluate(()=>window.DiamondIdentity.getIdentity().diamondId),'fixture');
    await page.evaluate(()=>window.setFixtureIdentity({diamondId:'fixture',name:'fixture',expiresAt:Date.now()+60000}));
    assert.equal(await page.locator('#accountName').innerText(),'fixture@Diamond.com');
    assert.equal(await button.getAttribute('aria-label'),'Open profile menu for fixture@Diamond.com');
    await page.evaluate(()=>window.setFixtureIdentity({diamondId:'fixture@diamond.com',name:'fixture@diamond.com',expiresAt:Date.now()+60000}));
    assert.equal(await page.locator('#accountHandle').innerText(),'fixture@Diamond.com');
    assert.equal(await page.evaluate(()=>window.DiamondIdentity.getIdentity().diamondId),'fixture@diamond.com');
    assert(await page.locator('#diamondIdSignOut').isVisible());assert(!(await page.locator('#diamondIdButton').isVisible()));
    await page.evaluate(()=>window.setFixtureIdentity({diamondId:'fixture',name:'Fixture Member',picture:'https://images.example.test/broken.svg',expiresAt:Date.now()+60000}));
    await page.locator('#profileInitials').waitFor({state:'visible'});
    assert.equal(await page.locator('#profileInitials').innerText(),'FM');
    await page.locator('#diamondIdSignOut').click();assert(await page.locator('#profileGuestIcon').isVisible());assert(await page.locator('#diamondIdButton').isVisible());
    assert.deepEqual(errors,[]);
    console.log('PASS: '+width+'px header, animated asset loaded, menu, keyboard, outside click, cart persistence, mocked member profile/sign-in action/logout');
    await ctx.close();
  }
} finally {await browser.close();await new Promise(resolve=>server.close(resolve));}
