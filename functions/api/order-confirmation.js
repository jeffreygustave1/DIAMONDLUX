const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
export async function onRequestGet({request,env}){
 try{
  if(!env.DB||!env.STRIPE_SECRET_KEY)return reply({error:"Payment confirmation is unavailable."},503);
  const u=new URL(request.url),sessionId=u.searchParams.get("session_id")||"",token=u.searchParams.get("token")||"";
  if(!/^cs_(test|live)_[A-Za-z0-9]+$/.test(sessionId)||token.length<50)return reply({error:"This confirmation link is invalid."},400);
  const order=await env.DB.prepare("SELECT id,email,total_cents,order_status,payment_status,created_at FROM orders WHERE stripe_session_id=? AND confirmation_token=?").bind(sessionId,token).first();
  if(!order)return reply({error:"We couldn't match this confirmation to an order."},404);
  const r=await fetch("https://api.stripe.com/v1/checkout/sessions/"+encodeURIComponent(sessionId),{headers:{authorization:"Bearer "+env.STRIPE_SECRET_KEY}});
  const s=await r.json();if(!r.ok)return reply({error:"Stripe could not confirm this payment yet."},502);
  if(s.metadata?.order_id!==order.id||Number(s.amount_total)!==Number(order.total_cents)||s.currency!=="usd")return reply({error:"Payment details did not match this order."},409);
  if(s.payment_status==="paid")await env.DB.prepare("UPDATE orders SET payment_status='paid',order_status='confirmed',stripe_payment_intent=? WHERE id=? AND payment_method='card'").bind(typeof s.payment_intent==="string"?s.payment_intent:null,order.id).run();
  return reply({orderId:order.id,paymentStatus:s.payment_status,sessionStatus:s.status,total:order.total_cents,createdAt:order.created_at});
 }catch{return reply({error:"We couldn't verify the payment yet. Please refresh in a moment."},500);}
}
