// Keep Supabase's response limit separate from commercial plan capacity.
export async function ownerPages<T>(
  page:(from:number,to:number)=>PromiseLike<{data:T[]|null;error:{message:string}|null}>
){
  const rows:T[]=[];
  for(let offset=0;;offset+=500){
    const {data,error}=await page(offset,offset+499);
    if(error || !data) throw Error(error?.message||'Consulta incompleta');
    rows.push(...data);
    if(data.length<500)return rows;
  }
}
