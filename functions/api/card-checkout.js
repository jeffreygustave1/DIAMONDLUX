const CATALOG = {
  suit:{name:"Signature Suit",price:24900,sizes:["S","M","L"]},
  shirt:{name:"Office Shirt",price:4900,sizes:["S","M","L"]},
  shoes:{name:"Smart & Church Shoes",price:9900,sizes:["7","8","9","10","11","12"]},
  shorts:{name:"Women's Legging Shorts",price:2900,sizes:["S","M","L"]},
  eyewear:{name:"Aviator Eyewear",price:5900,sizes:["One size"]}
};
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
const form=(obj)=>{const p=new URLSearchParams();for(const [k,v] of Object.entries(obj))p.set(k,String(v));return p};
async function stripePost(env,path,params,key){
 const r=await fetch("https://api.stripe.com/v1"+path,{method:"POST",headers:{authorization:"Bearer "+env.STRIPE_SECRET_KEY,"content-type":"application/x-www-form-urlencoded","idempotency-key":key},body:params});
 const d=await r.json();if(!r.ok)throw new Error(d.error?.message||"Stripe could not start checkout.");return d;
}
export async function onRequestPost({request,env}){
 try{
  if(!env.DB)return reply({error:"Order storage is not configured."},503);
  if(env.CARD_CHECKOUT_ENABLED!=="true")return reply({error:"Card checkout is currently paused. Please choose cash on delivery."},503);
  if(!env.STRIPE_SECRET_KEY)return reply({error:"Card checkout is not configured yet. Please choose cash on delivery."},503);
  const b=await request.json();
  if(String(b.website||"").trim())return reply({error:"Order could not be accepted."},400);
  const requestKey=String(b.requestKey||"");
  if(!/^[a-f0-9-]{36}$/i.test(requestKey))return reply({error:"Please refresh checkout and try again."},400);
  const name=String(b.name||"").trim().slice(0,120),email=String(b.email||"").trim().toLowerCase().slice(0,200);
  const phone=String(b.phone||"").trim().slice(0,40),address=String(b.address||"").trim().slice(0,240);
  const city=String(b.city||"").trim().slice(0,100),region=String(b.region||"").trim().slice(0,100),postal=String(b.postalCode||"").trim().slice(0,24);
  if(!name||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!address||!city||!region||!postal)return reply({error:"Please complete your name, valid email, street address, city, state, and ZIP code."},400);
  if(!Array.isArray(b.items)||!b.items.length||b.items.length>30)return reply({error:"Your shopping bag is empty or contains too many items."},400);
  const items=[];let subtotal=0;
  for(const line of b.items){const p=CATALOG[line.id],qty=Math.max(1,Math.min(10,Number(line.quantity)||1)),size=String(line.size||"");if(!p||!p.sizes.includes(size))return reply({error:"One of the selected products or sizes is unavailable."},400);subtotal+=p.price*qty;items.push({id:line.id,name:p.name,size,quantity:qty,unitPrice:p.price});}
  const shipping=subtotal>=15000?0:995,total=subtotal+shipping,now=new Date().toISOString();
  await env.DB.prepare("INSERT OR IGNORE INTO orders (id,request_key,confirmation_token,customer_name,email,phone,address,city,region,postal_code,country,items_json,subtotal_cents,shipping_cents,total_cents,payment_method,payment_status,order_status,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
   .bind("DL-"+crypto.randomUUID().replace(/-/g,"").slice(0,10).toUpperCase(),requestKey,crypto.randomUUID()+crypto.randomUUID(),name,email,phone,address,city,region,postal,"US",JSON.stringify(items),subtotal,shipping,total,"card","pending","received",now).run();
  const order=await env.DB.prepare("SELECT id,confirmation_token,stripe_session_id,total_cents FROM orders WHERE request_key=?").bind(requestKey).first();
  if(!order||order.total_cents!==total)return reply({error:"This checkout request was already used with different order details. Refresh checkout and try again."},409);
  if(order.stripe_session_id){const existing=await fetch("https://api.stripe.com/v1/checkout/sessions/"+encodeURIComponent(order.stripe_session_id),{headers:{authorization:"Bearer "+env.STRIPE_SECRET_KEY}});const session=await existing.json();if(existing.ok&&session.status==="open"&&session.url)return reply({url:session.url,orderId:order.id},200);}
  const origin=new URL(request.url).origin;
  const p=form({"mode":"payment","success_url":origin+"/order-confirmation.html?session_id={CHECKOUT_SESSION_ID}&token="+order.confirmation_token,"cancel_url":origin+"/?checkout=cancelled&order_id="+order.id,"customer_email":email,"client_reference_id":order.id,"billing_address_collection":"auto","metadata[order_id]":order.id,"metadata[brand]":"DiamondLux","submit_type":"pay","phone_number_collection[enabled]":"true"});
  let n=0;
  for(const item of items){p.set("line_items["+n+"][price_data][currency]","usd");p.set("line_items["+n+"][price_data][unit_amount]",String(item.unitPrice));p.set("line_items["+n+"][price_data][product_data][name]",item.name+" · "+item.size);p.set("line_items["+n+"][quantity]",String(item.quantity));n++;}
  if(shipping>0){p.set("line_items["+n+"][price_data][currency]","usd");p.set("line_items["+n+"][price_data][unit_amount]",String(shipping));p.set("line_items["+n+"][price_data][product_data][name]","Shipping");p.set("line_items["+n+"][quantity]","1");}
  const session=await stripePost(env,"/checkout/sessions",p,"diamondlux-order-"+requestKey);
  if(!session.url||!session.id)throw new Error("Stripe did not return a checkout link.");
  await env.DB.prepare("UPDATE orders SET stripe_session_id=? WHERE id=? AND request_key=?").bind(session.id,order.id,requestKey).run();
  return reply({url:session.url,orderId:order.id},200);
 }catch(e){return reply({error:e?.message||"Card checkout could not be started. Please try again."},500);}
}
