-- Secret Education Finance & Management System
-- Initial schema. Apply to a NEW Supabase project using the SQL Editor.
-- All financial amounts use NUMERIC(14,2). Financial records are voided/reversed, not deleted.

begin;
create extension if not exists pgcrypto;

DO $$ BEGIN CREATE TYPE public.app_role AS ENUM ('owner','administrator','accountant','fee_officer','hr_officer','auditor'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.invoice_status AS ENUM ('draft','issued','partially_paid','paid','void'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.record_status AS ENUM ('draft','posted','void'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

create sequence if not exists public.payment_receipt_seq start 1;
create sequence if not exists public.invoice_number_seq start 1;
create sequence if not exists public.voucher_number_seq start 1;

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  legal_name text,
  phone text,
  email text,
  address text,
  pan_number text,
  vat_number text,
  currency_code char(3) not null default 'NPR',
  fiscal_year_start_month smallint not null default 7 check (fiscal_year_start_month between 1 and 12),
  timezone text not null default 'Asia/Kathmandu',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  phone text,
  avatar_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.memberships (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(org_id,user_id)
);
create index if not exists memberships_user_org_idx on public.memberships(user_id,org_id) where is_active;

create or replace function public.is_org_member(p_org_id uuid)
returns boolean language sql stable security definer set search_path = public, auth
as $$ select exists(select 1 from public.memberships m where m.org_id=p_org_id and m.user_id=(select auth.uid()) and m.is_active); $$;

create or replace function public.has_org_role(p_org_id uuid, p_roles public.app_role[])
returns boolean language sql stable security definer set search_path = public, auth
as $$ select exists(select 1 from public.memberships m where m.org_id=p_org_id and m.user_id=(select auth.uid()) and m.is_active and m.role=any(p_roles)); $$;

revoke all on function public.is_org_member(uuid) from public;
revoke all on function public.has_org_role(uuid,public.app_role[]) from public;
grant execute on function public.is_org_member(uuid) to authenticated;
grant execute on function public.has_org_role(uuid,public.app_role[]) to authenticated;

create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  code text,
  name text not null,
  category text not null default 'Other',
  level text,
  duration_months integer check (duration_months is null or duration_months > 0),
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(org_id,code)
);
create index if not exists courses_org_name_idx on public.courses(org_id,name);

create table if not exists public.batches (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  course_id uuid not null references public.courses(id),
  name text not null,
  academic_year text,
  semester text,
  start_date date,
  end_date date,
  status text not null default 'planned' check(status in ('planned','active','completed','cancelled')),
  created_at timestamptz not null default now(),
  unique(org_id,course_id,name,academic_year)
);

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  student_no text not null,
  first_name text not null,
  last_name text,
  phone text,
  email text,
  date_of_birth date,
  gender text,
  guardian_name text,
  guardian_phone text,
  guardian_relation text,
  permanent_address text,
  temporary_address text,
  admission_date date not null default current_date,
  status text not null default 'active' check(status in ('enquiry','active','completed','withdrawn','suspended')),
  photo_path text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  unique(org_id,student_no)
);
create index if not exists students_org_name_idx on public.students(org_id,first_name,last_name);
create index if not exists students_org_status_idx on public.students(org_id,status);

create table if not exists public.enrollments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  student_id uuid not null references public.students(id),
  course_id uuid not null references public.courses(id),
  batch_id uuid references public.batches(id),
  academic_year text,
  semester text,
  start_date date not null default current_date,
  end_date date,
  course_fee numeric(14,2) not null default 0 check(course_fee>=0),
  discount_amount numeric(14,2) not null default 0 check(discount_amount>=0 and discount_amount<=course_fee),
  discount_reason text,
  status text not null default 'active' check(status in ('active','completed','withdrawn','transferred')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists enrollments_org_student_idx on public.enrollments(org_id,student_id);

create table if not exists public.fee_heads (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  name text not null,
  description text,
  default_amount numeric(14,2) not null default 0 check(default_amount>=0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(org_id,name)
);

create table if not exists public.chart_of_accounts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  code text not null,
  name text not null,
  account_type text not null check(account_type in ('asset','liability','equity','income','expense')),
  parent_id uuid references public.chart_of_accounts(id),
  is_system boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(org_id,code)
);

create table if not exists public.cash_accounts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  name text not null,
  account_type text not null check(account_type in ('cash','bank','wallet','other')),
  bank_name text,
  account_number_masked text,
  opening_balance numeric(14,2) not null default 0,
  opening_date date not null default current_date,
  gl_account_id uuid references public.chart_of_accounts(id),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(org_id,name)
);

create table if not exists public.fee_invoices (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  invoice_no text not null,
  student_id uuid not null references public.students(id),
  enrollment_id uuid references public.enrollments(id),
  issue_date date not null default current_date,
  due_date date,
  period_label text,
  subtotal numeric(14,2) not null default 0 check(subtotal>=0),
  discount_amount numeric(14,2) not null default 0 check(discount_amount>=0),
  total_amount numeric(14,2) not null default 0 check(total_amount>=0),
  status public.invoice_status not null default 'draft',
  notes text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  voided_at timestamptz,
  unique(org_id,invoice_no)
);
create index if not exists fee_invoices_org_student_idx on public.fee_invoices(org_id,student_id,due_date);
create index if not exists fee_invoices_org_status_idx on public.fee_invoices(org_id,status,due_date);

create table if not exists public.fee_invoice_items (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  invoice_id uuid not null references public.fee_invoices(id),
  fee_head_id uuid references public.fee_heads(id),
  description text not null,
  quantity numeric(12,2) not null default 1 check(quantity>0),
  unit_price numeric(14,2) not null check(unit_price>=0),
  line_total numeric(14,2) generated always as (round(quantity*unit_price,2)) stored,
  created_at timestamptz not null default now()
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  receipt_no text not null,
  student_id uuid not null references public.students(id),
  invoice_id uuid references public.fee_invoices(id),
  cash_account_id uuid not null references public.cash_accounts(id),
  amount numeric(14,2) not null check(amount>0),
  payment_method text not null check(payment_method in ('cash','bank_transfer','card','esewa','khalti','fonepay','cheque','other')),
  reference_no text,
  paid_at timestamptz not null default now(),
  idempotency_key text not null,
  status public.record_status not null default 'posted',
  notes text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  voided_at timestamptz,
  unique(org_id,receipt_no),
  unique(org_id,idempotency_key)
);
create index if not exists payments_org_student_idx on public.payments(org_id,student_id,paid_at);

create table if not exists public.staff (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  staff_no text not null,
  first_name text not null,
  last_name text,
  designation text not null default 'Teacher',
  phone text,
  email text,
  address text,
  subjects text[] not null default '{}',
  joining_date date,
  employment_status text not null default 'active' check(employment_status in ('active','on_leave','resigned','terminated')),
  base_salary numeric(14,2) not null default 0 check(base_salary>=0),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  unique(org_id,staff_no)
);
create index if not exists staff_org_name_idx on public.staff(org_id,first_name,last_name);

create table if not exists public.payroll_entries (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  staff_id uuid not null references public.staff(id),
  period_start date not null,
  period_end date not null,
  gross_salary numeric(14,2) not null check(gross_salary>=0),
  allowances numeric(14,2) not null default 0 check(allowances>=0),
  bonus numeric(14,2) not null default 0 check(bonus>=0),
  deductions numeric(14,2) not null default 0 check(deductions>=0),
  net_salary numeric(14,2) generated always as (gross_salary+allowances+bonus-deductions) stored,
  status public.record_status not null default 'draft',
  approved_at timestamptz,
  approved_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  unique(org_id,staff_id,period_start,period_end),
  check(period_end>=period_start),
  check(gross_salary+allowances+bonus>=deductions)
);

create table if not exists public.salary_payments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  payroll_entry_id uuid not null references public.payroll_entries(id),
  staff_id uuid not null references public.staff(id),
  cash_account_id uuid not null references public.cash_accounts(id),
  amount numeric(14,2) not null check(amount>0),
  payment_method text not null check(payment_method in ('cash','bank_transfer','card','esewa','khalti','fonepay','cheque','other')),
  paid_at timestamptz not null default now(),
  reference_no text,
  idempotency_key text not null,
  status public.record_status not null default 'posted',
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  unique(org_id,idempotency_key)
);

create table if not exists public.vendors (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  name text not null,
  phone text,
  email text,
  address text,
  pan_number text,
  notes text,
  created_at timestamptz not null default now(),
  unique(org_id,name)
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  voucher_no text not null,
  title text not null,
  category text not null,
  vendor_id uuid references public.vendors(id),
  cash_account_id uuid not null references public.cash_accounts(id),
  amount numeric(14,2) not null check(amount>0),
  expense_date date not null default current_date,
  payment_method text not null check(payment_method in ('cash','bank_transfer','card','esewa','khalti','fonepay','cheque','other')),
  reference_no text,
  status public.record_status not null default 'draft',
  notes text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  posted_at timestamptz,
  voided_at timestamptz,
  unique(org_id,voucher_no)
);
create index if not exists expenses_org_date_idx on public.expenses(org_id,expense_date);

create table if not exists public.other_income (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  voucher_no text not null,
  title text not null,
  category text not null,
  source_name text,
  cash_account_id uuid not null references public.cash_accounts(id),
  amount numeric(14,2) not null check(amount>0),
  received_date date not null default current_date,
  payment_method text not null check(payment_method in ('cash','bank_transfer','card','esewa','khalti','fonepay','cheque','other')),
  reference_no text,
  status public.record_status not null default 'draft',
  notes text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  posted_at timestamptz,
  unique(org_id,voucher_no)
);

create table if not exists public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  voucher_no text not null,
  entry_date date not null default current_date,
  memo text not null,
  source_type text,
  source_id uuid,
  status public.record_status not null default 'posted',
  posted_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  unique(org_id,voucher_no)
);
create table if not exists public.journal_lines (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  journal_entry_id uuid not null references public.journal_entries(id),
  account_id uuid not null references public.chart_of_accounts(id),
  description text,
  debit numeric(14,2) not null default 0 check(debit>=0),
  credit numeric(14,2) not null default 0 check(credit>=0),
  created_at timestamptz not null default now(),
  check ((debit>0 and credit=0) or (credit>0 and debit=0))
);
create index if not exists journal_lines_org_account_idx on public.journal_lines(org_id,account_id);

create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.organizations(id),
  actor_id uuid references auth.users(id),
  action text not null,
  table_name text not null,
  record_id text,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_logs_org_created_idx on public.audit_logs(org_id,created_at desc);

-- Enforce tenant-consistent relationships at the database layer. RLS protects rows;
-- these composite keys also prevent a row in one organisation referencing another org's records.
alter table public.courses add constraint courses_org_id_id_uk unique(org_id,id);
alter table public.batches add constraint batches_org_id_id_uk unique(org_id,id);
alter table public.students add constraint students_org_id_id_uk unique(org_id,id);
alter table public.enrollments add constraint enrollments_org_id_id_student_uk unique(org_id,id,student_id);
alter table public.fee_heads add constraint fee_heads_org_id_id_uk unique(org_id,id);
alter table public.chart_of_accounts add constraint coa_org_id_id_uk unique(org_id,id);
alter table public.cash_accounts add constraint cash_accounts_org_id_id_uk unique(org_id,id);
alter table public.fee_invoices add constraint invoices_org_id_id_student_uk unique(org_id,id,student_id);
alter table public.staff add constraint staff_org_id_id_uk unique(org_id,id);
alter table public.payroll_entries add constraint payroll_org_id_id_staff_uk unique(org_id,id,staff_id);
alter table public.vendors add constraint vendors_org_id_id_uk unique(org_id,id);
alter table public.journal_entries add constraint journals_org_id_id_uk unique(org_id,id);

alter table public.batches add constraint batches_course_same_org_fk
  foreign key(org_id,course_id) references public.courses(org_id,id);
alter table public.enrollments add constraint enrollments_student_same_org_fk
  foreign key(org_id,student_id) references public.students(org_id,id);
alter table public.enrollments add constraint enrollments_course_same_org_fk
  foreign key(org_id,course_id) references public.courses(org_id,id);
alter table public.enrollments add constraint enrollments_batch_same_org_fk
  foreign key(org_id,batch_id) references public.batches(org_id,id);
alter table public.cash_accounts add constraint cash_accounts_gl_same_org_fk
  foreign key(org_id,gl_account_id) references public.chart_of_accounts(org_id,id);
alter table public.chart_of_accounts add constraint coa_parent_same_org_fk
  foreign key(org_id,parent_id) references public.chart_of_accounts(org_id,id);
alter table public.fee_invoices add constraint invoices_student_same_org_fk
  foreign key(org_id,student_id) references public.students(org_id,id);
alter table public.fee_invoices add constraint invoices_enrollment_student_same_org_fk
  foreign key(org_id,enrollment_id,student_id) references public.enrollments(org_id,id,student_id);
alter table public.fee_invoice_items add constraint invoice_items_invoice_same_org_fk
  foreign key(org_id,invoice_id) references public.fee_invoices(org_id,id);
alter table public.fee_invoice_items add constraint invoice_items_fee_head_same_org_fk
  foreign key(org_id,fee_head_id) references public.fee_heads(org_id,id);
alter table public.payments add constraint payments_student_same_org_fk
  foreign key(org_id,student_id) references public.students(org_id,id);
alter table public.payments add constraint payments_invoice_student_same_org_fk
  foreign key(org_id,invoice_id,student_id) references public.fee_invoices(org_id,id,student_id);
alter table public.payments add constraint payments_cash_same_org_fk
  foreign key(org_id,cash_account_id) references public.cash_accounts(org_id,id);
alter table public.payroll_entries add constraint payroll_staff_same_org_fk
  foreign key(org_id,staff_id) references public.staff(org_id,id);
alter table public.salary_payments add constraint salary_payroll_staff_same_org_fk
  foreign key(org_id,payroll_entry_id,staff_id) references public.payroll_entries(org_id,id,staff_id);
alter table public.salary_payments add constraint salary_staff_same_org_fk
  foreign key(org_id,staff_id) references public.staff(org_id,id);
alter table public.salary_payments add constraint salary_cash_same_org_fk
  foreign key(org_id,cash_account_id) references public.cash_accounts(org_id,id);
alter table public.expenses add constraint expenses_cash_same_org_fk
  foreign key(org_id,cash_account_id) references public.cash_accounts(org_id,id);
alter table public.expenses add constraint expenses_vendor_same_org_fk
  foreign key(org_id,vendor_id) references public.vendors(org_id,id);
alter table public.other_income add constraint other_income_cash_same_org_fk
  foreign key(org_id,cash_account_id) references public.cash_accounts(org_id,id);
alter table public.journal_lines add constraint journal_lines_entry_same_org_fk
  foreign key(org_id,journal_entry_id) references public.journal_entries(org_id,id);
alter table public.journal_lines add constraint journal_lines_account_same_org_fk
  foreign key(org_id,account_id) references public.chart_of_accounts(org_id,id);

-- Seed a practical default chart of accounts and default cash/bank account for each new organisation.
create or replace function public.seed_org_finance_defaults()
returns trigger language plpgsql security definer set search_path=public
as $$
declare cash_gl uuid;
begin
  insert into public.chart_of_accounts(org_id,code,name,account_type,is_system) values
    (new.id,'1000','Cash and Bank','asset',true),
    (new.id,'1100','Student Fee Receivable','asset',true),
    (new.id,'2000','Accounts Payable','liability',true),
    (new.id,'2100','Salary Payable','liability',true),
    (new.id,'3000','Owner / Capital','equity',true),
    (new.id,'4000','Course Fee Revenue','income',true),
    (new.id,'4100','Other Income','income',true),
    (new.id,'5000','Operating Expenses','expense',true),
    (new.id,'5100','Salary Expenses','expense',true)
  on conflict(org_id,code) do nothing;
  select id into cash_gl from public.chart_of_accounts where org_id=new.id and code='1000';
  insert into public.cash_accounts(org_id,name,account_type,opening_balance,gl_account_id)
  values(new.id,'Cash in Hand','cash',0,cash_gl) on conflict(org_id,name) do nothing;
  return new;
end $$;
drop trigger if exists trg_seed_org_finance_defaults on public.organizations;
create trigger trg_seed_org_finance_defaults after insert on public.organizations for each row execute function public.seed_org_finance_defaults();

-- Create a profile automatically when Supabase Auth creates a user.
create or replace function public.handle_new_auth_user()
returns trigger language plpgsql security definer set search_path=public
as $$ begin
  insert into public.profiles(id,full_name) values(new.id,coalesce(new.raw_user_meta_data->>'full_name','')) on conflict(id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_auth_user();

-- Generic audit trigger. Audit log rows are insert-only for clients.
create or replace function public.capture_audit_log()
returns trigger language plpgsql security definer set search_path=public,auth
as $$
declare old_json jsonb; new_json jsonb; org_value uuid; record_value text; action_value text;
begin
  if TG_OP='DELETE' then old_json=to_jsonb(OLD); new_json=null; else old_json=case when TG_OP='INSERT' then null else to_jsonb(OLD) end; new_json=to_jsonb(NEW); end if;
  org_value=coalesce((new_json->>'org_id')::uuid,(old_json->>'org_id')::uuid);
  record_value=coalesce(new_json->>'id',old_json->>'id');
  action_value=lower(TG_OP);
  if org_value is not null then insert into public.audit_logs(org_id,actor_id,action,table_name,record_id,old_data,new_data)
    values(org_value,(select auth.uid()),action_value,TG_TABLE_NAME,record_value,old_json,new_json); end if;
  if TG_OP='DELETE' then return OLD; else return NEW; end if;
end $$;

-- Maintain updated_at consistently for mutable profile/reference rows.
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path=public
as $$ begin new.updated_at=now(); return new; end $$;
do $$
declare t text;
begin
 foreach t in array array['organizations','profiles','courses','students','enrollments','fee_invoices','staff'] loop
  execute format('drop trigger if exists set_%I_updated_at on public.%I',t,t);
  execute format('create trigger set_%I_updated_at before update on public.%I for each row execute function public.set_updated_at()',t,t);
 end loop;
end $$;

do $$
declare t text;
begin
 foreach t in array array['organizations','memberships','courses','batches','students','enrollments','fee_heads','fee_invoices','fee_invoice_items','cash_accounts','payments','staff','payroll_entries','salary_payments','vendors','expenses','other_income','journal_entries','journal_lines'] loop
  execute format('drop trigger if exists audit_%I on public.%I',t,t);
  execute format('create trigger audit_%I after insert or update or delete on public.%I for each row execute function public.capture_audit_log()',t,t);
 end loop;
end $$;

-- Create a student and their first course enrolment atomically.
create or replace function public.create_student_with_enrollment(p_org_id uuid,p_student_data jsonb,p_enrollment_data jsonb)
returns uuid language plpgsql security definer set search_path=public,auth
as $$
declare s public.students; e public.enrollments; new_student_id uuid; course_org uuid; batch_course uuid;
begin
 if not public.has_org_role(p_org_id,array['owner','administrator','accountant','fee_officer']::public.app_role[]) then raise exception 'Not authorised to create student records'; end if;
 select * into s from jsonb_populate_record(null::public.students,p_student_data);
 select * into e from jsonb_populate_record(null::public.enrollments,p_enrollment_data);
 if s.student_no is null or length(trim(s.student_no))=0 or s.first_name is null or length(trim(s.first_name))=0 then raise exception 'Student ID and first name are required'; end if;
 if e.course_id is null then raise exception 'A course must be selected'; end if;
 if e.course_fee is null or e.course_fee<0 or coalesce(e.discount_amount,0)<0 or coalesce(e.discount_amount,0)>e.course_fee then raise exception 'Invalid course fee or discount'; end if;
 select org_id into course_org from public.courses where id=e.course_id;
 if course_org is distinct from p_org_id then raise exception 'Selected course does not belong to this institute'; end if;
 if e.batch_id is not null then
  select course_id into batch_course from public.batches where id=e.batch_id and org_id=p_org_id;
  if batch_course is null or batch_course<>e.course_id then raise exception 'Selected batch does not belong to the selected course'; end if;
 end if;
 insert into public.students(org_id,student_no,first_name,last_name,phone,email,date_of_birth,gender,guardian_name,guardian_phone,guardian_relation,permanent_address,temporary_address,admission_date,status,notes)
 values(p_org_id,s.student_no,trim(s.first_name),nullif(trim(s.last_name),''),nullif(trim(s.phone),''),nullif(trim(s.email),''),s.date_of_birth,s.gender,nullif(trim(s.guardian_name),''),nullif(trim(s.guardian_phone),''),nullif(trim(s.guardian_relation),''),s.permanent_address,s.temporary_address,coalesce(s.admission_date,current_date),coalesce(s.status,'active'),s.notes)
 returning id into new_student_id;
 insert into public.enrollments(org_id,student_id,course_id,batch_id,academic_year,semester,start_date,course_fee,discount_amount,status)
 values(p_org_id,new_student_id,e.course_id,e.batch_id,nullif(trim(e.academic_year),''),nullif(trim(e.semester),''),coalesce(e.start_date,s.admission_date,current_date),e.course_fee,coalesce(e.discount_amount,0),'active');
 return new_student_id;
end $$;

-- Add cash/bank account and post its opening balance as a balanced journal entry.
create or replace function public.create_cash_account(p_org_id uuid,p_name text,p_account_type text,p_bank_name text,p_account_number_masked text,p_opening_balance numeric,p_opening_date date)
returns uuid language plpgsql security definer set search_path=public,auth
as $$
declare cash_gl uuid; equity_gl uuid; new_id uuid; journal_id uuid; v_no text;
begin
 if not public.has_org_role(p_org_id,array['owner','administrator','accountant']::public.app_role[]) then raise exception 'Not authorised to create accounts'; end if;
 if length(trim(coalesce(p_name,'')))=0 then raise exception 'Account name is required'; end if;
 if p_opening_balance is null or p_opening_balance<0 then raise exception 'Opening balance cannot be negative'; end if;
 select id into cash_gl from public.chart_of_accounts where org_id=p_org_id and code='1000';
 select id into equity_gl from public.chart_of_accounts where org_id=p_org_id and code='3000';
 if cash_gl is null or equity_gl is null then raise exception 'Default accounting accounts are missing'; end if;
 insert into public.cash_accounts(org_id,name,account_type,bank_name,account_number_masked,opening_balance,opening_date,gl_account_id)
 values(p_org_id,trim(p_name),p_account_type,nullif(trim(p_bank_name),''),nullif(trim(p_account_number_masked),''),p_opening_balance,coalesce(p_opening_date,current_date),cash_gl) returning id into new_id;
 if p_opening_balance>0 then
  v_no='JV-'||to_char(coalesce(p_opening_date,current_date),'YYYY')||'-'||lpad(nextval('public.voucher_number_seq')::text,6,'0');
  insert into public.journal_entries(org_id,voucher_no,entry_date,memo,source_type,source_id,posted_by)
  values(p_org_id,v_no,coalesce(p_opening_date,current_date),'Opening balance · '||trim(p_name),'account_opening',new_id,auth.uid()) returning id into journal_id;
  insert into public.journal_lines(org_id,journal_entry_id,account_id,description,debit,credit) values
  (p_org_id,journal_id,cash_gl,'Opening cash/bank balance',p_opening_balance,0),
  (p_org_id,journal_id,equity_gl,'Opening balance equity',0,p_opening_balance);
 end if;
 return new_id;
end $$;

-- Transactional invoice issuance: debit receivable, credit course-fee revenue.
create or replace function public.issue_fee_invoice(p_invoice_id uuid)
returns uuid language plpgsql security definer set search_path=public,auth
as $$
declare inv public.fee_invoices; receivable_id uuid; revenue_id uuid; subtotal_value numeric(14,2); total_value numeric(14,2); j_id uuid; v_no text;
begin
 select * into inv from public.fee_invoices where id=p_invoice_id for update;
 if not found then raise exception 'Invoice not found'; end if;
 if not public.has_org_role(inv.org_id,array['owner','administrator','accountant','fee_officer']::public.app_role[]) then raise exception 'Not authorised to issue invoices'; end if;
 if inv.status<>'draft' then raise exception 'Only draft invoices can be issued'; end if;
 select coalesce(sum(line_total),0) into subtotal_value from public.fee_invoice_items where invoice_id=inv.id and org_id=inv.org_id;
 total_value=subtotal_value-inv.discount_amount;
 if total_value<=0 then raise exception 'Invoice total must be greater than zero'; end if;
 select id into receivable_id from public.chart_of_accounts where org_id=inv.org_id and code='1100';
 select id into revenue_id from public.chart_of_accounts where org_id=inv.org_id and code='4000';
 if receivable_id is null or revenue_id is null then raise exception 'Default accounting accounts are missing'; end if;
 v_no='JV-'||to_char(current_date,'YYYY')||'-'||lpad(nextval('public.voucher_number_seq')::text,6,'0');
 insert into public.journal_entries(org_id,voucher_no,entry_date,memo,source_type,source_id,posted_by)
 values(inv.org_id,v_no,inv.issue_date,'Fee invoice '||inv.invoice_no,'fee_invoice',inv.id,auth.uid()) returning id into j_id;
 insert into public.journal_lines(org_id,journal_entry_id,account_id,description,debit,credit) values
 (inv.org_id,j_id,receivable_id,'Student fee receivable',total_value,0),
 (inv.org_id,j_id,revenue_id,'Course fee revenue',0,total_value);
 update public.fee_invoices set subtotal=subtotal_value,total_amount=total_value,status='issued',updated_at=now() where id=inv.id;
 return j_id;
end $$;

-- Create a one-line invoice and issue it atomically from the finance UI.
create or replace function public.create_and_issue_fee_invoice(p_org_id uuid,p_student_id uuid,p_enrollment_id uuid,p_issue_date date,p_due_date date,p_period_label text,p_item_description text,p_amount numeric,p_discount numeric,p_notes text)
returns uuid language plpgsql security definer set search_path=public,auth
as $$
declare invoice_id_value uuid; generated_invoice_no text; enrollment_student uuid;
begin
 if not public.has_org_role(p_org_id,array['owner','administrator','accountant','fee_officer']::public.app_role[]) then raise exception 'Not authorised to create fee invoices'; end if;
 if p_amount is null or p_amount<=0 then raise exception 'Invoice amount must be greater than zero'; end if;
 if coalesce(p_discount,0)<0 or coalesce(p_discount,0)>=p_amount then raise exception 'Discount must be less than the invoice amount'; end if;
 if not exists(select 1 from public.students where id=p_student_id and org_id=p_org_id) then raise exception 'Student not found in this institute'; end if;
 if p_enrollment_id is not null then
  select student_id into enrollment_student from public.enrollments where id=p_enrollment_id and org_id=p_org_id;
  if enrollment_student is distinct from p_student_id then raise exception 'Selected enrolment does not belong to this student'; end if;
 end if;
 generated_invoice_no='SE-INV-'||to_char(coalesce(p_issue_date,current_date),'YYYY')||'-'||lpad(nextval('public.invoice_number_seq')::text,6,'0');
 insert into public.fee_invoices(org_id,invoice_no,student_id,enrollment_id,issue_date,due_date,period_label,discount_amount,status,notes,created_by)
 values(p_org_id,generated_invoice_no,p_student_id,p_enrollment_id,coalesce(p_issue_date,current_date),p_due_date,p_period_label,coalesce(p_discount,0),'draft',p_notes,auth.uid()) returning id into invoice_id_value;
 insert into public.fee_invoice_items(org_id,invoice_id,description,quantity,unit_price)
 values(p_org_id,invoice_id_value,coalesce(nullif(trim(p_item_description),''),'Course fee'),1,p_amount);
 perform public.issue_fee_invoice(invoice_id_value);
 return invoice_id_value;
end $$;

-- Transactional fee payment. A unique idempotency key prevents duplicate submissions.
create or replace function public.post_fee_payment(p_invoice_id uuid,p_cash_account_id uuid,p_amount numeric,p_payment_method text,p_reference_no text,p_idempotency_key text)
returns table(payment_id uuid,receipt_no text) language plpgsql security definer set search_path=public,auth
as $$
declare inv public.fee_invoices; cash public.cash_accounts; due_value numeric(14,2); paid_value numeric(14,2); new_payment uuid; new_receipt text; receivable_id uuid; j_id uuid; v_no text;
begin
 select * into inv from public.fee_invoices where id=p_invoice_id for update;
 if not found then raise exception 'Invoice not found'; end if;
 if not public.has_org_role(inv.org_id,array['owner','administrator','accountant','fee_officer']::public.app_role[]) then raise exception 'Not authorised to collect fees'; end if;
 if p_idempotency_key is not null and exists(select 1 from public.payments where org_id=inv.org_id and idempotency_key=p_idempotency_key) then
   return query select p.id,p.receipt_no from public.payments p where p.org_id=inv.org_id and p.idempotency_key=p_idempotency_key; return;
 end if;
 if p_amount is null or p_amount<=0 then raise exception 'Payment must be greater than zero'; end if;
 if p_idempotency_key is null or length(trim(p_idempotency_key))<8 then raise exception 'A valid idempotency key is required'; end if;
 select * into cash from public.cash_accounts where id=p_cash_account_id and org_id=inv.org_id and is_active for update;
 if not found then raise exception 'Cash or bank account not found'; end if;
 select coalesce(sum(amount),0) into paid_value from public.payments where invoice_id=inv.id and status='posted';
 due_value=inv.total_amount-paid_value;
 if inv.status not in ('issued','partially_paid') then raise exception 'Invoice is not open for payment'; end if;
 if p_amount>due_value then raise exception 'Payment exceeds outstanding invoice balance'; end if;
 new_receipt='SE-REC-'||to_char(current_date,'YYYY')||'-'||lpad(nextval('public.payment_receipt_seq')::text,6,'0');
 insert into public.payments(org_id,receipt_no,student_id,invoice_id,cash_account_id,amount,payment_method,reference_no,idempotency_key,created_by)
 values(inv.org_id,new_receipt,inv.student_id,inv.id,cash.id,p_amount,p_payment_method,p_reference_no,p_idempotency_key,auth.uid()) returning id into new_payment;
 select id into receivable_id from public.chart_of_accounts where org_id=inv.org_id and code='1100';
 v_no='JV-'||to_char(current_date,'YYYY')||'-'||lpad(nextval('public.voucher_number_seq')::text,6,'0');
 insert into public.journal_entries(org_id,voucher_no,entry_date,memo,source_type,source_id,posted_by)
 values(inv.org_id,v_no,current_date,'Fee receipt '||new_receipt,'payment',new_payment,auth.uid()) returning id into j_id;
 insert into public.journal_lines(org_id,journal_entry_id,account_id,description,debit,credit) values
 (inv.org_id,j_id,cash.gl_account_id,'Cash/bank received',p_amount,0),
 (inv.org_id,j_id,receivable_id,'Student receivable cleared',0,p_amount);
 if paid_value+p_amount=inv.total_amount then update public.fee_invoices set status='paid',updated_at=now() where id=inv.id;
 else update public.fee_invoices set status='partially_paid',updated_at=now() where id=inv.id; end if;
 return query select new_payment,new_receipt;
end $$;

-- Post a draft expense and its double-entry journal in one database transaction.
create or replace function public.post_expense(p_expense_id uuid)
returns uuid language plpgsql security definer set search_path=public,auth
as $$
declare ex public.expenses; cash public.cash_accounts; expense_gl uuid; j_id uuid; v_no text;
begin
 select * into ex from public.expenses where id=p_expense_id for update;
 if not found then raise exception 'Expense not found'; end if;
 if not public.has_org_role(ex.org_id,array['owner','administrator','accountant']::public.app_role[]) then raise exception 'Not authorised to post expenses'; end if;
 if ex.status<>'draft' then raise exception 'Only draft expenses can be posted'; end if;
 select * into cash from public.cash_accounts where id=ex.cash_account_id and org_id=ex.org_id and is_active for update;
 if not found then raise exception 'Cash account not found'; end if;
 select id into expense_gl from public.chart_of_accounts where org_id=ex.org_id and code='5000';
 v_no='JV-'||to_char(current_date,'YYYY')||'-'||lpad(nextval('public.voucher_number_seq')::text,6,'0');
 insert into public.journal_entries(org_id,voucher_no,entry_date,memo,source_type,source_id,posted_by)
 values(ex.org_id,v_no,ex.expense_date,'Expense: '||ex.title,'expense',ex.id,auth.uid()) returning id into j_id;
 insert into public.journal_lines(org_id,journal_entry_id,account_id,description,debit,credit) values
 (ex.org_id,j_id,expense_gl,ex.category,ex.amount,0),
 (ex.org_id,j_id,cash.gl_account_id,'Paid from '||cash.name,0,ex.amount);
 update public.expenses set status='posted',posted_at=now() where id=ex.id;
 return j_id;
end $$;

create or replace function public.post_other_income(p_income_id uuid)
returns uuid language plpgsql security definer set search_path=public,auth
as $$
declare inc public.other_income; cash public.cash_accounts; income_gl uuid; j_id uuid; v_no text;
begin
 select * into inc from public.other_income where id=p_income_id for update;
 if not found then raise exception 'Income record not found'; end if;
 if not public.has_org_role(inc.org_id,array['owner','administrator','accountant']::public.app_role[]) then raise exception 'Not authorised to post income'; end if;
 if inc.status<>'draft' then raise exception 'Only draft income can be posted'; end if;
 select * into cash from public.cash_accounts where id=inc.cash_account_id and org_id=inc.org_id and is_active for update;
 if not found then raise exception 'Cash account not found'; end if;
 select id into income_gl from public.chart_of_accounts where org_id=inc.org_id and code='4100';
 v_no='JV-'||to_char(current_date,'YYYY')||'-'||lpad(nextval('public.voucher_number_seq')::text,6,'0');
 insert into public.journal_entries(org_id,voucher_no,entry_date,memo,source_type,source_id,posted_by)
 values(inc.org_id,v_no,inc.received_date,'Other income: '||inc.title,'other_income',inc.id,auth.uid()) returning id into j_id;
 insert into public.journal_lines(org_id,journal_entry_id,account_id,description,debit,credit) values
 (inc.org_id,j_id,cash.gl_account_id,'Received into '||cash.name,inc.amount,0),
 (inc.org_id,j_id,income_gl,inc.category,0,inc.amount);
 update public.other_income set status='posted',posted_at=now() where id=inc.id;
 return j_id;
end $$;

create or replace function public.approve_payroll_entry(p_payroll_entry_id uuid)
returns uuid language plpgsql security definer set search_path=public,auth
as $$
declare pe public.payroll_entries; salary_expense_id uuid; salary_payable_id uuid; j_id uuid; v_no text;
begin
 select * into pe from public.payroll_entries where id=p_payroll_entry_id for update;
 if not found then raise exception 'Payroll entry not found'; end if;
 if not public.has_org_role(pe.org_id,array['owner','administrator','accountant','hr_officer']::public.app_role[]) then raise exception 'Not authorised to approve payroll'; end if;
 if pe.status<>'draft' then raise exception 'Only draft payroll entries can be approved'; end if;
 select id into salary_expense_id from public.chart_of_accounts where org_id=pe.org_id and code='5100';
 select id into salary_payable_id from public.chart_of_accounts where org_id=pe.org_id and code='2100';
 v_no='JV-'||to_char(current_date,'YYYY')||'-'||lpad(nextval('public.voucher_number_seq')::text,6,'0');
 insert into public.journal_entries(org_id,voucher_no,entry_date,memo,source_type,source_id,posted_by)
 values(pe.org_id,v_no,pe.period_end,'Payroll accrual','payroll',pe.id,auth.uid()) returning id into j_id;
 insert into public.journal_lines(org_id,journal_entry_id,account_id,description,debit,credit) values
 (pe.org_id,j_id,salary_expense_id,'Salary expense',pe.net_salary,0),
 (pe.org_id,j_id,salary_payable_id,'Salary payable',0,pe.net_salary);
 update public.payroll_entries set status='posted',approved_at=now(),approved_by=auth.uid() where id=pe.id;
 return j_id;
end $$;

create or replace function public.post_salary_payment(p_payroll_entry_id uuid,p_cash_account_id uuid,p_amount numeric,p_payment_method text,p_reference_no text,p_idempotency_key text)
returns uuid language plpgsql security definer set search_path=public,auth
as $$
declare pe public.payroll_entries; cash public.cash_accounts; paid_value numeric(14,2); payable_id uuid; j_id uuid; v_no text; new_id uuid;
begin
 select * into pe from public.payroll_entries where id=p_payroll_entry_id for update;
 if not found then raise exception 'Payroll entry not found'; end if;
 if not public.has_org_role(pe.org_id,array['owner','administrator','accountant','hr_officer']::public.app_role[]) then raise exception 'Not authorised to pay salary'; end if;
 if pe.status<>'posted' then raise exception 'Approve payroll before payment'; end if;
 if p_amount is null or p_amount<=0 then raise exception 'Payment must be greater than zero'; end if;
 if p_idempotency_key is null or length(trim(p_idempotency_key))<8 then raise exception 'A valid idempotency key is required'; end if;
 if exists(select 1 from public.salary_payments where org_id=pe.org_id and idempotency_key=p_idempotency_key) then select id into new_id from public.salary_payments where org_id=pe.org_id and idempotency_key=p_idempotency_key; return new_id; end if;
 select * into cash from public.cash_accounts where id=p_cash_account_id and org_id=pe.org_id and is_active for update;
 if not found then raise exception 'Cash account not found'; end if;
 select coalesce(sum(amount),0) into paid_value from public.salary_payments where payroll_entry_id=pe.id and status='posted';
 if p_amount>pe.net_salary-paid_value then raise exception 'Payment exceeds unpaid salary'; end if;
 insert into public.salary_payments(org_id,payroll_entry_id,staff_id,cash_account_id,amount,payment_method,reference_no,idempotency_key,created_by)
 values(pe.org_id,pe.id,pe.staff_id,cash.id,p_amount,p_payment_method,p_reference_no,p_idempotency_key,auth.uid()) returning id into new_id;
 select id into payable_id from public.chart_of_accounts where org_id=pe.org_id and code='2100';
 v_no='JV-'||to_char(current_date,'YYYY')||'-'||lpad(nextval('public.voucher_number_seq')::text,6,'0');
 insert into public.journal_entries(org_id,voucher_no,entry_date,memo,source_type,source_id,posted_by)
 values(pe.org_id,v_no,current_date,'Salary payment','salary_payment',new_id,auth.uid()) returning id into j_id;
 insert into public.journal_lines(org_id,journal_entry_id,account_id,description,debit,credit) values
 (pe.org_id,j_id,payable_id,'Salary payable settled',p_amount,0),
 (pe.org_id,j_id,cash.gl_account_id,'Paid from '||cash.name,0,p_amount);
 return new_id;
end $$;

-- RLS on every exposed business table.
do $$
declare t text;
begin
 foreach t in array array['organizations','memberships','courses','batches','students','enrollments','fee_heads','chart_of_accounts','cash_accounts','fee_invoices','fee_invoice_items','payments','staff','payroll_entries','salary_payments','vendors','expenses','other_income','journal_entries','journal_lines','audit_logs'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on table public.%I from anon, authenticated',t);
 end loop;
end $$;

-- Profiles are private to the authenticated user and org administrators only where explicitly needed.
alter table public.profiles enable row level security;
revoke all on table public.profiles from anon,authenticated;
grant select,update on public.profiles to authenticated;
create policy profiles_read_self on public.profiles for select to authenticated using(id=(select auth.uid()));
create policy profiles_update_self on public.profiles for update to authenticated using(id=(select auth.uid())) with check(id=(select auth.uid()));

-- Minimum client privileges: no direct deletion from any finance table.
grant select,insert,update on public.organizations,public.memberships,public.courses,public.batches,public.students,public.enrollments,public.fee_heads,public.cash_accounts,public.fee_invoices,public.fee_invoice_items,public.staff,public.payroll_entries,public.vendors,public.expenses,public.other_income to authenticated;
grant select on public.chart_of_accounts,public.payments,public.salary_payments,public.journal_entries,public.journal_lines,public.audit_logs to authenticated;
revoke insert on public.students,public.enrollments,public.fee_invoices,public.fee_invoice_items,public.cash_accounts from authenticated;
revoke update on public.enrollments,public.fee_invoice_items,public.cash_accounts from authenticated;
grant select on public.enrollments,public.fee_invoices,public.fee_invoice_items,public.cash_accounts to authenticated;
grant update on public.students to authenticated;

create policy org_select_member on public.organizations for select to authenticated using(public.is_org_member(id));
create policy org_update_admin on public.organizations for update to authenticated using(public.has_org_role(id,array['owner','administrator']::public.app_role[])) with check(public.has_org_role(id,array['owner','administrator']::public.app_role[]));
create policy memberships_select_member on public.memberships for select to authenticated using(public.is_org_member(org_id));
create policy memberships_insert_admin on public.memberships for insert to authenticated with check(public.has_org_role(org_id,array['owner','administrator']::public.app_role[]));
create policy memberships_update_admin on public.memberships for update to authenticated using(public.has_org_role(org_id,array['owner','administrator']::public.app_role[])) with check(public.has_org_role(org_id,array['owner','administrator']::public.app_role[]));

-- Operational/reference data.
do $$
declare t text;
begin
 foreach t in array array['courses','batches','students','enrollments','fee_heads','cash_accounts','vendors'] loop
  execute format('create policy %I_select on public.%I for select to authenticated using(public.is_org_member(org_id))',t,t);
  execute format('create policy %I_insert on public.%I for insert to authenticated with check(public.has_org_role(org_id,array[''owner'',''administrator'',''accountant'',''fee_officer'']::public.app_role[]))',t,t);
  execute format('create policy %I_update on public.%I for update to authenticated using(public.has_org_role(org_id,array[''owner'',''administrator'',''accountant'',''fee_officer'']::public.app_role[])) with check(public.has_org_role(org_id,array[''owner'',''administrator'',''accountant'',''fee_officer'']::public.app_role[]))',t,t);
 end loop;
end $$;

-- Staff records may be managed by HR as well as finance administrators.
create policy staff_select on public.staff for select to authenticated using(public.is_org_member(org_id));
create policy staff_insert on public.staff for insert to authenticated with check(public.has_org_role(org_id,array['owner','administrator','accountant','hr_officer']::public.app_role[]));
create policy staff_update on public.staff for update to authenticated using(public.has_org_role(org_id,array['owner','administrator','accountant','hr_officer']::public.app_role[])) with check(public.has_org_role(org_id,array['owner','administrator','accountant','hr_officer']::public.app_role[]));

-- Invoices and invoice items.
create policy invoices_select on public.fee_invoices for select to authenticated using(public.is_org_member(org_id));
create policy invoices_insert on public.fee_invoices for insert to authenticated with check(public.has_org_role(org_id,array['owner','administrator','accountant','fee_officer']::public.app_role[]) and status='draft');
create policy invoices_update_draft on public.fee_invoices for update to authenticated using(public.has_org_role(org_id,array['owner','administrator','accountant','fee_officer']::public.app_role[]) and status='draft') with check(public.has_org_role(org_id,array['owner','administrator','accountant','fee_officer']::public.app_role[]) and status='draft');
create policy invoice_items_select on public.fee_invoice_items for select to authenticated using(public.is_org_member(org_id));
create policy invoice_items_insert on public.fee_invoice_items for insert to authenticated with check(public.has_org_role(fee_invoice_items.org_id,array['owner','administrator','accountant','fee_officer']::public.app_role[]) and exists(select 1 from public.fee_invoices i where i.id=fee_invoice_items.invoice_id and i.org_id=fee_invoice_items.org_id and i.status='draft'));

-- Financial records are client-readable only; create/post using controlled insert + RPCs.
create policy payments_select on public.payments for select to authenticated using(public.is_org_member(org_id));
create policy payroll_entries_select on public.payroll_entries for select to authenticated using(public.is_org_member(org_id));
create policy payroll_entries_insert on public.payroll_entries for insert to authenticated with check(public.has_org_role(org_id,array['owner','administrator','accountant','hr_officer']::public.app_role[]) and status='draft');
create policy payroll_entries_update_draft on public.payroll_entries for update to authenticated using(public.has_org_role(org_id,array['owner','administrator','accountant','hr_officer']::public.app_role[]) and status='draft') with check(public.has_org_role(org_id,array['owner','administrator','accountant','hr_officer']::public.app_role[]) and status='draft');
create policy salary_payments_select on public.salary_payments for select to authenticated using(public.is_org_member(org_id));
create policy expenses_select on public.expenses for select to authenticated using(public.is_org_member(org_id));
create policy expenses_insert on public.expenses for insert to authenticated with check(public.has_org_role(org_id,array['owner','administrator','accountant']::public.app_role[]) and status='draft');
create policy expenses_update_draft on public.expenses for update to authenticated using(public.has_org_role(org_id,array['owner','administrator','accountant']::public.app_role[]) and status='draft') with check(public.has_org_role(org_id,array['owner','administrator','accountant']::public.app_role[]) and status='draft');
create policy income_select on public.other_income for select to authenticated using(public.is_org_member(org_id));
create policy income_insert on public.other_income for insert to authenticated with check(public.has_org_role(org_id,array['owner','administrator','accountant']::public.app_role[]) and status='draft');
create policy income_update_draft on public.other_income for update to authenticated using(public.has_org_role(org_id,array['owner','administrator','accountant']::public.app_role[]) and status='draft') with check(public.has_org_role(org_id,array['owner','administrator','accountant']::public.app_role[]) and status='draft');
create policy coa_select on public.chart_of_accounts for select to authenticated using(public.is_org_member(org_id));
create policy journal_entries_select on public.journal_entries for select to authenticated using(public.is_org_member(org_id));
create policy journal_lines_select on public.journal_lines for select to authenticated using(public.is_org_member(org_id));
create policy audit_select on public.audit_logs for select to authenticated using(public.has_org_role(org_id,array['owner','administrator','accountant','auditor']::public.app_role[]));

-- Restrict reads by job role as well as writes. The dashboard adapts to these scopes.
drop policy if exists courses_select on public.courses;
create policy courses_select on public.courses for select to authenticated using(public.has_org_role(org_id,array['owner','administrator','accountant','fee_officer','auditor']::public.app_role[]));
drop policy if exists batches_select on public.batches;
create policy batches_select on public.batches for select to authenticated using(public.has_org_role(org_id,array['owner','administrator','accountant','fee_officer','auditor']::public.app_role[]));
drop policy if exists students_select on public.students;
create policy students_select on public.students for select to authenticated using(public.has_org_role(org_id,array['owner','administrator','accountant','fee_officer','auditor']::public.app_role[]));
drop policy if exists enrollments_select on public.enrollments;
create policy enrollments_select on public.enrollments for select to authenticated using(public.has_org_role(org_id,array['owner','administrator','accountant','fee_officer','auditor']::public.app_role[]));
drop policy if exists fee_heads_select on public.fee_heads;
create policy fee_heads_select on public.fee_heads for select to authenticated using(public.has_org_role(org_id,array['owner','administrator','accountant','fee_officer','auditor']::public.app_role[]));
drop policy if exists cash_accounts_select on public.cash_accounts;
create policy cash_accounts_select on public.cash_accounts for select to authenticated using(public.is_org_member(org_id));
drop policy if exists vendors_select on public.vendors;
create policy vendors_select on public.vendors for select to authenticated using(public.has_org_role(org_id,array['owner','administrator','accountant','auditor']::public.app_role[]));
drop policy if exists staff_select on public.staff;
create policy staff_select on public.staff for select to authenticated using(public.has_org_role(org_id,array['owner','administrator','accountant','hr_officer','auditor']::public.app_role[]));
drop policy if exists invoices_select on public.fee_invoices;
create policy invoices_select on public.fee_invoices for select to authenticated using(public.has_org_role(org_id,array['owner','administrator','accountant','fee_officer','auditor']::public.app_role[]));
drop policy if exists invoice_items_select on public.fee_invoice_items;
create policy invoice_items_select on public.fee_invoice_items for select to authenticated using(public.has_org_role(org_id,array['owner','administrator','accountant','fee_officer','auditor']::public.app_role[]));
drop policy if exists payments_select on public.payments;
create policy payments_select on public.payments for select to authenticated using(public.has_org_role(org_id,array['owner','administrator','accountant','fee_officer','auditor']::public.app_role[]));
drop policy if exists payroll_entries_select on public.payroll_entries;
create policy payroll_entries_select on public.payroll_entries for select to authenticated using(public.has_org_role(org_id,array['owner','administrator','accountant','hr_officer','auditor']::public.app_role[]));
drop policy if exists salary_payments_select on public.salary_payments;
create policy salary_payments_select on public.salary_payments for select to authenticated using(public.has_org_role(org_id,array['owner','administrator','accountant','hr_officer','auditor']::public.app_role[]));
drop policy if exists expenses_select on public.expenses;
create policy expenses_select on public.expenses for select to authenticated using(public.has_org_role(org_id,array['owner','administrator','accountant','auditor']::public.app_role[]));
drop policy if exists income_select on public.other_income;
create policy income_select on public.other_income for select to authenticated using(public.has_org_role(org_id,array['owner','administrator','accountant','auditor']::public.app_role[]));
drop policy if exists coa_select on public.chart_of_accounts;
create policy coa_select on public.chart_of_accounts for select to authenticated using(public.has_org_role(org_id,array['owner','administrator','accountant','auditor']::public.app_role[]));
drop policy if exists journal_entries_select on public.journal_entries;
create policy journal_entries_select on public.journal_entries for select to authenticated using(public.has_org_role(org_id,array['owner','administrator','accountant','auditor']::public.app_role[]));
drop policy if exists journal_lines_select on public.journal_lines;
create policy journal_lines_select on public.journal_lines for select to authenticated using(public.has_org_role(org_id,array['owner','administrator','accountant','auditor']::public.app_role[]));

-- RPC grants. Functions verify membership/role again inside PostgreSQL.
revoke all on function public.create_student_with_enrollment(uuid,jsonb,jsonb) from public;
revoke all on function public.create_cash_account(uuid,text,text,text,text,numeric,date) from public;
revoke all on function public.create_and_issue_fee_invoice(uuid,uuid,uuid,date,date,text,text,numeric,numeric,text) from public;
revoke all on function public.issue_fee_invoice(uuid) from public;
revoke all on function public.post_fee_payment(uuid,uuid,numeric,text,text,text) from public;
revoke all on function public.post_expense(uuid) from public;
revoke all on function public.post_other_income(uuid) from public;
revoke all on function public.approve_payroll_entry(uuid) from public;
revoke all on function public.post_salary_payment(uuid,uuid,numeric,text,text,text) from public;
grant execute on function public.create_student_with_enrollment(uuid,jsonb,jsonb) to authenticated;
grant execute on function public.create_cash_account(uuid,text,text,text,text,numeric,date) to authenticated;
grant execute on function public.create_and_issue_fee_invoice(uuid,uuid,uuid,date,date,text,text,numeric,numeric,text) to authenticated;
grant execute on function public.issue_fee_invoice(uuid) to authenticated;
grant execute on function public.post_fee_payment(uuid,uuid,numeric,text,text,text) to authenticated;
grant execute on function public.post_expense(uuid) to authenticated;
grant execute on function public.post_other_income(uuid) to authenticated;
grant execute on function public.approve_payroll_entry(uuid) to authenticated;
grant execute on function public.post_salary_payment(uuid,uuid,numeric,text,text,text) to authenticated;

-- Private document bucket. Object names must begin with the organisation UUID folder.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('secret-education-private','secret-education-private',false,10485760,array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict(id) do nothing;
create policy secret_documents_select on storage.objects for select to authenticated using(bucket_id='secret-education-private' and public.is_org_member(((storage.foldername(name))[1])::uuid));
create policy secret_documents_insert on storage.objects for insert to authenticated with check(bucket_id='secret-education-private' and public.has_org_role(((storage.foldername(name))[1])::uuid,array['owner','administrator','accountant','fee_officer','hr_officer']::public.app_role[]));
create policy secret_documents_update on storage.objects for update to authenticated using(bucket_id='secret-education-private' and public.has_org_role(((storage.foldername(name))[1])::uuid,array['owner','administrator','accountant','fee_officer','hr_officer']::public.app_role[])) with check(bucket_id='secret-education-private' and public.has_org_role(((storage.foldername(name))[1])::uuid,array['owner','administrator','accountant','fee_officer','hr_officer']::public.app_role[]));

revoke all on function public.seed_org_finance_defaults() from public;
revoke all on function public.handle_new_auth_user() from public;
revoke all on function public.capture_audit_log() from public;
revoke all on function public.set_updated_at() from public;
revoke all on all sequences in schema public from anon, authenticated;

commit;

-- FIRST-ADMIN SETUP (run separately after creating your first user in Authentication > Users):
-- 1. Create an organization:
-- insert into public.organizations(name,legal_name,currency_code) values ('Secret Education','Secret Education','NPR') returning id;
-- 2. Add the first Auth user as owner (replace both IDs):
-- insert into public.memberships(org_id,user_id,role) values ('ORGANIZATION_UUID','AUTH_USER_UUID','owner');
