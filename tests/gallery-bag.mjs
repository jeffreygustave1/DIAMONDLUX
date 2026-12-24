import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { chromium } from "playwright";
const html = await fs.readFile(new URL("../index.html", import.meta.url), "utf8");
const browser = await chromium.launch({headless:true});
const testUrl = "https://diamondlux-test.invalid/";
try {
 for(const viewport of [{width:1440,height:900},{width:375,height:812}]){
  const context=await browser.newContext({viewport,isMobile:viewport.width<500,hasTouch:viewport.width<500});
  const page=await context.newPage();
  let checkoutRequests=0;
  await page.route("**/*",async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.hostname==="diamondlux-test.invalid"&&u.pathname==="/")return route.fulfill({contentType:"text/html",body:html});
   if(u.pathname==="/api/card-checkout"||u.pathname==="/api/order")checkoutRequests++;
   if(u.hostname==="diamondlux-test.invalid"&&u.pathname.startsWith("/api/"))return route.fulfill({contentType:"application/json",body:JSON.stringify({authenticated:false})});
   return route.abort();
  });
  await page.goto(testUrl);await page.locator(".product").first().waitFor();
  const fit=await page.locator(".product-image img").evaluateAll(images=>images.every(img=>getComputedStyle(img).objectFit==="contain"&&getComputedStyle(img).transform==="none"));
  assert.equal(fit,true,"all listing images contain the original photo");
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"no horizontal overflow at viewport");
  await page.getByRole("button",{name:"View Dress Shoes details"}).click();
  assert.equal(await page.locator("#productDetail").evaluate(el=>el.open),true);
  assert.equal(await page.locator("#detailPhoto").evaluate(el=>getComputedStyle(el).objectFit),"contain");
  const box=await page.locator("#productDetail").boundingBox();
  assert.ok(box.x>=0&&box.x+box.width<=viewport.width+1,"dialog fits viewport");
  assert.equal(await page.locator("#detailThumbs button").count(),1,"only verified reference photo presented");
  await page.locator("#detailZoom").click();assert.equal(await page.locator("#detailStage").evaluate(el=>el.classList.contains("zoomed")),true);
  await page.locator("#detailZoom").click();
  await page.locator("#detailAdd").click();
  assert.match(await page.locator("#detailStatus").innerText(),/Choose a size/);
  await page.locator("#detailSize").selectOption("9");await page.locator("#detailQuantity").selectOption("2");
  await page.locator("#detailAdd").click();
  await page.locator("#bagBackdrop.show").waitFor();
  assert.equal(await page.locator("#bagCount").innerText(),"2");
  assert.match(await page.locator("#bagNotice").innerText(),/2 × Dress Shoes · 9 added/);
  assert.match(await page.locator("#bagContent").innerText(),/\$198\.00/);
  await page.reload();assert.equal(await page.locator("#bagCount").innerText(),"2");
  await page.locator('.product[data-id="shoes"] .select-size').selectOption("9");
  await page.locator('[data-add="shoes"]').click();
  assert.equal(await page.locator(".cart-item").count(),1);
  assert.equal(await page.locator(".qty span").innerText(),"3");
  await page.locator("#closeBag").click();
  await page.locator('.product[data-id="shoes"] .select-size').selectOption("10");
  await page.locator('[data-add="shoes"]').click();
  assert.equal(await page.locator(".cart-item").count(),2);
  assert.equal(await page.locator("#bagCount").innerText(),"4");
  await page.locator('[data-remove="1"]').click();await page.locator('[data-remove="0"]').click();
  assert.equal(await page.locator("#bagCount").innerText(),"0");
  assert.equal(await page.locator("#bagNotice").innerText(),"");
  assert.equal(checkoutRequests,0,"no order or checkout submitted");
  console.log("PASS",viewport.width+"x"+viewport.height,"photo fit, modal, size guard, zoom, persisted bag, variant merge/removal");
  await context.close();
 }
} finally {await browser.close();}
