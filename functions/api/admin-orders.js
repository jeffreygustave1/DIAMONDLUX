function authorized(request,env){const header=request.headers.get("authorization")||"";return !!env.ADMIN_TOKEN&&header==="Bearer "+env.ADMIN_TOKEN;}
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
export async function onRequestGet({request,env}){
  if(!authorized(request,env)) return reply({error:"Admin authorization required."},401);
  try{
    const rows=await env.DB.prepare("SELECT id,customer_name,email,phone,address,city,region,postal_code,items_json,subtotal_cents,shipping_cents,total_cents,payment_method,payment_status,order_status,created_at FROM orders ORDER BY created_at DESC LIMIT 200").all();
    return reply({orders:(rows.results||[]).map(x=>({...x,items:JSON.parse(x.items_json||"[]")}))});
  }catch{return reply({error:"Orders could not be loaded."},500);}
}
export async function onRequestPatch({request,env}){
  if(!authorized(request,env)) return reply({error:"Admin authorization required."},401);
  try{
    const b=await request.json(), id=String(b.id||"");
    const orderStatus=String(b.orderStatus||""), paymentStatus=String(b.paymentStatus||"");
    const validOrder=["received","confirmed","processing","shipped","delivered","cancelled"];
    const validPayment=["pending","paid","failed","refunded"];
    if(!/^DL-[A-F0-9]{10}$/.test(id)||!validOrder.includes(orderStatus)||!validPayment.includes(paymentStatus)) return reply({error:"Invalid order update."},400);
    const result=await env.DB.prepare("UPDATE orders SET order_status=?,payment_status=? WHERE id=?").bind(orderStatus,paymentStatus,id).run();
    if(!result.meta?.changes) return reply({error:"Order not found."},404);
    return reply({ok:true,id,orderStatus,paymentStatus});
  }catch{return reply({error:"Order could not be updated."},500);}
}
