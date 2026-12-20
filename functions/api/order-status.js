export async function onRequestGet({request,env}) {
  const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
  try {
    if(!env.DB) return reply({error:"Order tracking is unavailable."},503);
    const url=new URL(request.url), id=String(url.searchParams.get("orderId")||"").trim().toUpperCase(), email=String(url.searchParams.get("email")||"").trim().toLowerCase();
    if(!/^DL-[A-F0-9]{10}$/.test(id)||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply({error:"Enter the order reference and email address used at checkout."},400);
    const row=await env.DB.prepare("SELECT id,order_status,payment_status,total_cents,created_at FROM orders WHERE id=? AND email=?").bind(id,email).first();
    if(!row) return reply({error:"We couldn't find an order with those details."},404);
    return reply({orderId:row.id,status:row.order_status,paymentStatus:row.payment_status,total:row.total_cents,createdAt:row.created_at});
  } catch { return reply({error:"Order tracking could not be completed. Please try again."},500); }
}
