function authorized(request,env){const header=request.headers.get("authorization")||"";return !!env.ADMIN_TOKEN&&header==="Bearer "+env.ADMIN_TOKEN;}
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
export async function onRequestGet({request,env}){
  if(!authorized(request,env)) return reply({error:"Admin authorization required."},401);
  try{
    const [rows, inventory]=await Promise.all([
      env.DB.prepare("SELECT id,customer_name,email,phone,address,city,region,postal_code,items_json,subtotal_cents,shipping_cents,total_cents,payment_method,payment_status,order_status,created_at FROM orders ORDER BY created_at DESC LIMIT 200").all(),
      env.DB.prepare("SELECT product_id,product_name,stock_quantity,is_active,updated_at FROM product_inventory ORDER BY product_name").all()
    ]);
    return reply({orders:(rows.results||[]).map(x=>({...x,items:JSON.parse(x.items_json||"[]")})),inventory:inventory.results||[]});
  }catch{return reply({error:"Orders could not be loaded."},500);}
}
export async function onRequestPatch({request,env}){
  if(!authorized(request,env)) return reply({error:"Admin authorization required."},401);
  try{
    const b=await request.json();
    if(b.productId!==undefined){
      const productId=String(b.productId||"");
      const stock=b.stockQuantity===null||b.stockQuantity===""?null:Number(b.stockQuantity);
      const active=b.isActive===true?1:b.isActive===false?0:-1;
      const names={suit:"Signature Suit",shirt:"Office Shirt",shoes:"Smart & Church Shoes",shorts:"Women's Legging Shorts",eyewear:"Aviator Eyewear"};
      if(!names[productId]||!(stock===null||(Number.isInteger(stock)&&stock>=0&&stock<=100000))||active<0) return reply({error:"Enter a valid stock quantity and availability setting."},400);
      await env.DB.prepare("INSERT INTO product_inventory (product_id,product_name,stock_quantity,is_active,updated_at) VALUES (?,?,?,?,?) ON CONFLICT(product_id) DO UPDATE SET product_name=excluded.product_name,stock_quantity=excluded.stock_quantity,is_active=excluded.is_active,updated_at=excluded.updated_at")
        .bind(productId,names[productId],stock,active,new Date().toISOString()).run();
      return reply({ok:true,productId,stockQuantity:stock,isActive:!!active});
    }
    const id=String(b.id||"");
    const orderStatus=String(b.orderStatus||""), paymentStatus=String(b.paymentStatus||"");
    const validOrder=["received","confirmed","processing","shipped","delivered","cancelled"];
    const validPayment=["pending","paid","failed","refunded"];
    if(!/^DL-[A-F0-9]{10}$/.test(id)||!validOrder.includes(orderStatus)||!validPayment.includes(paymentStatus)) return reply({error:"Invalid order update."},400);
    const current=await env.DB.prepare("SELECT order_status FROM orders WHERE id=?").bind(id).first();
    if(!current) return reply({error:"Order not found."},404);
    if(current.order_status==="cancelled"&&orderStatus!=="cancelled") return reply({error:"Cancelled orders cannot be reopened. Create a new order instead."},409);
    const result=await env.DB.prepare("UPDATE orders SET order_status=?,payment_status=? WHERE id=?").bind(orderStatus,paymentStatus,id).run();
    if(!result.meta?.changes) return reply({error:"Order not found."},404);
    return reply({ok:true,id,orderStatus,paymentStatus});
  }catch{return reply({error:"Order could not be updated."},500);}
}
