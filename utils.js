export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
export const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
export const money = (value, currency = 'NPR') => new Intl.NumberFormat('en-IN', {style:'currency', currency, maximumFractionDigits:2}).format(Number(value || 0));
export const dateText = value => value ? new Date(`${String(value).slice(0,10)}T00:00:00Z`).toLocaleDateString('en-GB',{timeZone:'UTC',day:'2-digit',month:'short',year:'numeric'}) : '—';
export const dateTimeText = value => value ? new Date(value).toLocaleString('en-GB',{timeZone:'Asia/Kathmandu',day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}) : '—';
export const today = () => {
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kathmandu',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
  const values=Object.fromEntries(parts.map(part=>[part.type,part.value]));
  return `${values.year}-${values.month}-${values.day}`;
};
export const monthKey = value => String(value || '').slice(0,7);
export const initials = value => String(value || 'SE').trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();
export const sum = (items, field) => (items || []).reduce((total,item)=>total+Number(typeof field === 'function' ? field(item) : item[field] || 0),0);
export const idempotencyKey = () => globalThis.crypto?.randomUUID?.() || `se-${Date.now()}-${Math.random().toString(36).slice(2)}`;
export function showToast(message, type='info') {
  const toast = $('#toast'); if (!toast) return;
  toast.textContent = message; toast.className = `toast show ${type}`;
  clearTimeout(showToast.timer); showToast.timer = setTimeout(()=>toast.className='toast', 3200);
}
export function downloadCsv(filename, rows) {
  const csv = rows.map(row=>row.map(value=>`"${String(value ?? '').replace(/"/g,'""')}"`).join(',')).join('\r\n');
  const blob = new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'});
  const url = URL.createObjectURL(blob); const link = document.createElement('a');
  link.href=url; link.download=filename; link.click(); URL.revokeObjectURL(url);
}
export function formatError(error) {
  if (!error) return 'Something went wrong.';
  const msg = error.message || String(error);
  if (/Failed to fetch/i.test(msg)) return 'Could not reach Supabase. Check the project URL and network connection.';
  if (/row-level security|permission denied/i.test(msg)) return 'You do not have permission to perform this action. Ask an administrator to check your role.';
  return msg;
}
