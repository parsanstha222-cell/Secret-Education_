// Pure finance calculations shared by the dashboard and unit tests.
export function invoiceOutstanding(invoice, payments) {
  if (!invoice || ['draft','void'].includes(invoice.status)) return 0;
  const paid=(payments||[]).filter(p=>p.invoice_id===invoice.id&&p.status==='posted').reduce((a,p)=>a+Number(p.amount||0),0);
  return Math.max(0,Number(invoice.total_amount||0)-paid);
}
export function payrollOutstanding(entry, salaryPayments) {
  if (!entry || entry.status!=='posted') return 0;
  const paid=(salaryPayments||[]).filter(p=>p.payroll_entry_id===entry.id&&p.status==='posted').reduce((a,p)=>a+Number(p.amount||0),0);
  return Math.max(0,Number(entry.net_salary||0)-paid);
}
export function journalIsBalanced(lines, tolerance=0.005) {
  const debit=(lines||[]).reduce((a,line)=>a+Number(line.debit||0),0);
  const credit=(lines||[]).reduce((a,line)=>a+Number(line.credit||0),0);
  return Math.abs(debit-credit)<tolerance;
}
export function cashAccountBalance(account, payments, income, expenses, salaryPayments) {
  const id=account.id;
  const incoming=(payments||[]).filter(x=>x.cash_account_id===id&&x.status==='posted').reduce((a,x)=>a+Number(x.amount||0),0)
    +(income||[]).filter(x=>x.cash_account_id===id&&x.status==='posted').reduce((a,x)=>a+Number(x.amount||0),0);
  const outgoing=(expenses||[]).filter(x=>x.cash_account_id===id&&x.status==='posted').reduce((a,x)=>a+Number(x.amount||0),0)
    +(salaryPayments||[]).filter(x=>x.cash_account_id===id&&x.status==='posted').reduce((a,x)=>a+Number(x.amount||0),0);
  return Number(account.opening_balance||0)+incoming-outgoing;
}
