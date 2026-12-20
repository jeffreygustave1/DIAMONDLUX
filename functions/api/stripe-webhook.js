const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
async function verify(raw,header,secret){
 const parts=Object.fromEntries(String(header||"").split(",").map(x=>x.split("=").map(y=>y.trim())));
 const timestamp=parts.t,signature=parts.v1;if(!timestamp||!signature||!/^\d+$/.test(timestamp))return false;
 if(Math.abs(Date.now()/1000-Number(timestamp))>300)return false;
 const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const digest=await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(timestamp+"."+raw));
 const expected=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
 if(expected.length!==signature.length)return false;let diff=0;for(let i=0;i<expected.length;i++)diff|=expected.charCodeAt(i)^signature.charCodeAt(i);return diff===0;
}
async function retrieveSession(env,id){const r=await fetch("https://api.stripe.com/v1/checkout/sessions/"+encodeURIComponent(id),{headers:{authorization:"Bearer "+env.STRIPE_SECRET_KEY}});const d=await r.json();if(!r.ok)throw new Error(d.error?.message||"Could not retrieve Checkout Session.");return d;}
export async function onRequestPost({request,env}){
 try{
  if(!env.DB||!env.STRIPE_SECRET_KEY||!env.STRIPE_WEBHOOK_SECRET)return reply({error:"Webhook is not configured."},503);
  const raw=await request.text();if(!(await verify(raw,request.headers.get("stripe-signature"),env.STRIPE_WEBHOOK_SECRET)))return reply({error:"Invalid Stripe signature."},400);
  const event=JSON.parse(raw),sessionId=event.data?.object?.id;
  const supported=["checkout.session.completed","checkout.session.async_payment_succeeded","checkout.session.async_payment_failed","checkout.session.expired"];
  if(!supported.includes(event.type))return reply({received:true,ignored:true});
  const session=await retrieveSession(env,sessionId),orderId=String(session.metadata?.order_id||session.client_reference_id||"");
  const order=await env.DB.prepare("SELECT id,total_cents,stripe_session_id FROM orders WHERE id=?").bind(orderId).first();
  if(!order||order.stripe_session_id&&order.stripe_session_id!==session.id)return reply({error:"Order/session mismatch."},400);
  if(Number(session.amount_total)!==Number(order.total_cents)||session.currency!=="usd")return reply({error:"Payment amount mismatch."},400);
  const paid=session.payment_status==="paid",failed=session.status==="expired"||event.type==="checkout.session.async_payment_failed";
  await env.DB.prepare("INSERT OR IGNORE INTO stripe_events (event_id,event_type,processed_at) VALUES (?,?,?)").bind(event.id,event.type,new Date().toISOString()).run();
  const eventRow=await env.DB.prepare("SELECT event_id FROM stripe_events WHERE event_id=?").bind(event.id).first();
  if(!eventRow)return reply({error:"Could not record webhook event."},500);
  await env.DB.prepare("UPDATE orders SET stripe_session_id=?,stripe_payment_intent=?,payment_status=?,order_status=CASE WHEN ?='paid' THEN 'confirmed' WHEN ?='failed' THEN 'received' ELSE order_status END WHERE id=? AND payment_method='card' AND (payment_status!='paid' OR ?='paid')")
   .bind(session.id,typeof session.payment_intent==="string"?session.payment_intent:null,paid?"paid":failed?"failed":"pending",paid?"paid":"",failed?"failed":"",order.id,paid?"paid":"").run();
  return reply({received:true});
 }catch(e){return reply({error:"Webhook processing failed. Stripe can retry this event."},500);}
}
