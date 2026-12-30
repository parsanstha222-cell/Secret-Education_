import test from 'node:test';
import assert from 'node:assert/strict';
import { invoiceOutstanding, payrollOutstanding, journalIsBalanced, cashAccountBalance } from '../js/financeMath.js';

test('invoice outstanding subtracts posted payments and ignores drafts',()=>{
  const invoice={id:'i1',status:'partially_paid',total_amount:'25000.00'};
  const payments=[{invoice_id:'i1',status:'posted',amount:'5000'},{invoice_id:'i1',status:'posted',amount:2000},{invoice_id:'i1',status:'draft',amount:9000}];
  assert.equal(invoiceOutstanding(invoice,payments),18000);
});

test('invoice outstanding never becomes negative',()=>{
  assert.equal(invoiceOutstanding({id:'i',status:'paid',total_amount:100},[{invoice_id:'i',status:'posted',amount:120}]),0);
});

test('draft and void invoices do not create receivables',()=>{
  assert.equal(invoiceOutstanding({id:'i',status:'draft',total_amount:100},[]),0);
  assert.equal(invoiceOutstanding({id:'i',status:'void',total_amount:100},[]),0);
});

test('salary payable is period-specific and uses posted salary payments only',()=>{
  const entry={id:'p1',status:'posted',net_salary:42000};
  const payments=[{payroll_entry_id:'p1',status:'posted',amount:12000},{payroll_entry_id:'p1',status:'draft',amount:10000},{payroll_entry_id:'p2',status:'posted',amount:5000}];
  assert.equal(payrollOutstanding(entry,payments),30000);
});

test('journal entry must balance debits and credits',()=>{
  assert.equal(journalIsBalanced([{debit:100,credit:0},{debit:0,credit:100}]),true);
  assert.equal(journalIsBalanced([{debit:100,credit:0},{debit:0,credit:99}]),false);
});

test('cash account balance includes only posted movements for the selected account',()=>{
  const account={id:'cash',opening_balance:1000};
  const payments=[{cash_account_id:'cash',status:'posted',amount:400},{cash_account_id:'bank',status:'posted',amount:900}];
  const income=[{cash_account_id:'cash',status:'posted',amount:100}];
  const expenses=[{cash_account_id:'cash',status:'posted',amount:250}];
  const salary=[{cash_account_id:'cash',status:'posted',amount:50}];
  assert.equal(cashAccountBalance(account,payments,income,expenses,salary),1200);
});
