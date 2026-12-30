import { getSupabase } from './supabase.js';
import { APP_CONFIG } from './config.js';

export async function getMemberships(userId) {
  const {data,error}=await getSupabase().from('memberships').select('id,org_id,role,is_active,organizations(id,name,currency_code,fiscal_year_start_month)').eq('user_id',userId).eq('is_active',true).order('created_at');
  if(error) throw error; return data || [];
}
export async function listRows(table,orgId,{select='*',order='created_at',ascending=false,from=0,to=APP_CONFIG.pageSize-1,filters=[],searchTerm='',searchFields=[]}={}) {
  let query=getSupabase().from(table).select(select,{count:'exact'}).eq('org_id',orgId);
  for(const [method,column,value] of filters) query=query[method](column,value);
  const term=String(searchTerm||'').trim().replace(/[,%()\\]/g,' ').replace(/\s+/g,' ').slice(0,80);
  if(term && searchFields.length){
    const pattern=`%${term}%`;
    query=query.or(searchFields.map(field=>`${field}.ilike.${pattern}`).join(','));
  }
  if(order) query=query.order(order,{ascending,nullsFirst:false});
  const {data,error,count}=await query.range(from,to); if(error) throw error;
  return {data:data||[],count:count||0};
}
export async function listAll(table,orgId,select='*',order='created_at') {
  const client=getSupabase();
  const pageSize=1000;let offset=0;const rows=[];
  while(true){
    const {data,error}=await client.from(table).select(select).eq('org_id',orgId).order(order,{ascending:false}).range(offset,offset+pageSize-1);
    if(error) throw error;
    rows.push(...(data||[]));
    if(!data||data.length<pageSize)break;
    offset+=pageSize;
  }
  return rows;
}
export async function insertRow(table,row) {
  const {data,error}=await getSupabase().from(table).insert(row).select('*').single(); if(error) throw error; return data;
}
export async function updateRow(table,id,changes) {
  const {data,error}=await getSupabase().from(table).update(changes).eq('id',id).select('*').single(); if(error) throw error; return data;
}
export async function callRpc(name,args) {
  const {data,error}=await getSupabase().rpc(name,args); if(error) throw error; return data;
}
export async function getOrgDetails(orgId) {
  const {data,error}=await getSupabase().from('organizations').select('*').eq('id',orgId).single(); if(error) throw error; return data;
}
