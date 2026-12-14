-- Payment methods dedicated to Jasa Desain.
-- This table is intentionally separate from public.payment_methods used by Kelas Desain.
-- QRIS image is read from the existing public Storage bucket: payment-methods.

create table if not exists public.design_payment_methods (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  bank_name text,
  account_name text,
  account_number text,
  qr_image_path text,
  instructions text,
  is_active boolean not null default true,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.design_payment_methods enable row level security;

grant usage on schema public to service_role;
grant select, insert, update, delete on table public.design_payment_methods to service_role;

insert into public.design_payment_methods
  (code, name, bank_name, account_name, account_number, qr_image_path, instructions, is_active, position, updated_at)
values
  (
    'jago-syariah',
    'Jago Syariah',
    'Bank Jago Syariah',
    null,
    '506620455550',
    null,
    'Transfer sesuai nominal invoice. Pastikan nomor rekening tujuan benar sebelum menyelesaikan transfer.',
    true,
    1,
    now()
  ),
  (
    'hana-bank',
    'Hana Bank',
    'Hana Bank',
    null,
    '12489586536',
    null,
    'Transfer sesuai nominal invoice. Pastikan nomor rekening tujuan benar sebelum menyelesaikan transfer.',
    true,
    2,
    now()
  ),
  (
    'qris-kiki-creator',
    'QRIS Kiki Kreator',
    'QRIS',
    'Kiki Creator Design',
    null,
    'qris-kiki-creator-design.jpeg',
    'Scan QRIS sesuai nominal pada invoice. Pastikan nama merchant yang tampil sesuai sebelum mengonfirmasi pembayaran.',
    true,
    3,
    now()
  )
on conflict (code) do update set
  name = excluded.name,
  bank_name = excluded.bank_name,
  account_name = excluded.account_name,
  account_number = excluded.account_number,
  qr_image_path = excluded.qr_image_path,
  instructions = excluded.instructions,
  is_active = excluded.is_active,
  position = excluded.position,
  updated_at = now();

-- No anon/authenticated policies are created. Portal reads and payment-proof
-- validation are performed server-side with the service_role client only.
