const CATALOG = {
  suit: { name:"Signature Suit", price:24900, sizes:["S","M","L"] },
  shirt: { name:"Office Shirt", price:4900, sizes:["S","M","L"] },
  shoes: { name:"Smart & Church Shoes", price:9900, sizes:["7","8","9","10","11","12"] },
  shorts: { name:"Women's Legging Shorts", price:2900, sizes:["S","M","L"] },
  eyewear: { name:"Aviator Eyewear", price:5900, sizes:["One size"] }
};
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
export async function onRequestPost({request,env}) {
  try {
    if(!env.DB) return reply({error:"Order storage is not configured."},503);
    const b=await request.json();
    if(String(b.website||"").trim()) return reply({error:"Order could not be accepted."},400);
    const name=String(b.name||"").trim().slice(0,120), email=String(b.email||"").trim().toLowerCase().slice(0,200);
    const phone=String(b.phone||"").trim().slice(0,40), address=String(b.address||"").trim().slice(0,240);
    const city=String(b.city||"").trim().slice(0,100), region=String(b.region||"").trim().slice(0,100), postal=String(b.postalCode||"").trim().slice(0,24);
    if(!name||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!address||!city||!region||!postal) return reply({error:"Please complete your name, valid email, street address, city, state, and ZIP code."},400);
    if(!Array.isArray(b.items)||!b.items.length||b.items.length>30) return reply({error:"Your shopping bag is empty or contains too many items."},400);
    const items=[]; let subtotal=0;
    for(const line of b.items) {
      const p=CATALOG[line.id], qty=Math.max(1,Math.min(10,Number(line.quantity)||1)), size=String(line.size||"");
      if(!p||!p.sizes.includes(size)) return reply({error:"One of the selected products or sizes is unavailable."},400);
      subtotal += p.price*qty; items.push({id:line.id,name:p.name,size,quantity:qty,unitPrice:p.price});
    }
    const quantities=new Map();
    for(const item of items) quantities.set(item.id,(quantities.get(item.id)||0)+item.quantity);
    const ids=[...quantities.keys()], placeholders=ids.map(()=>"?").join(",");
    const stockRows=await env.DB.prepare("SELECT product_id,stock_quantity,is_active FROM product_inventory WHERE product_id IN ("+placeholders+")").bind(...ids).all();
    const stockById=new Map((stockRows.results||[]).map(row=>[row.product_id,row]));
    for(const [productId,requested] of quantities){
      const stock=stockById.get(productId);
      if(!stock||!stock.is_active||(stock.stock_quantity!==null&&stock.stock_quantity<requested))
        return reply({error:"One or more products are unavailable in the requested quantity. Please update your bag or contact the store."},409);
    }
    const shipping=subtotal>=15000?0:995, total=subtotal+shipping, id="DL-"+crypto.randomUUID().replace(/-/g,"").slice(0,10).toUpperCase(), now=new Date().toISOString();
    await env.DB.prepare("INSERT INTO orders (id,customer_name,email,phone,address,city,region,postal_code,country,items_json,subtotal_cents,shipping_cents,total_cents,payment_method,payment_status,order_status,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
      .bind(id,name,email,phone,address,city,region,postal,"US",JSON.stringify(items),subtotal,shipping,total,"cash_on_delivery","pending","received",now).run();
    return reply({ok:true,orderId:id,subtotal,shipping,total,paymentMethod:"Cash on delivery",message:"Your order request has been received. Payment is collected on delivery; the store team must confirm availability and delivery details."},201);
  } catch(e) {
    if(String(e?.message||e).includes("PRODUCT_UNAVAILABLE")) return reply({error:"Stock changed while your order was being placed. Please review your bag and try again."},409);
    return reply({error:"We couldn't place your order. Please try again."},500);
  }
}
