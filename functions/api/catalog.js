const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","access-control-allow-origin":new URL("https://diamondlux.pages.dev").origin,"vary":"Origin"}});
export async function onRequestGet({env}) {
  if(!env.DB) return reply({error:"Catalog availability is temporarily unavailable."},503);
  try {
    const rows=await env.DB.prepare("SELECT product_id,is_active,stock_quantity FROM product_inventory").all();
    return reply({products:(rows.results||[]).map(p=>({id:p.product_id,available:!!p.is_active&&(p.stock_quantity===null||p.stock_quantity>0)}))});
  } catch {
    return reply({error:"Catalog availability is temporarily unavailable."},503);
  }
}
