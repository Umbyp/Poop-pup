create table if not exists shop_settings (
  id text primary key default 'main',
  shop_name text not null default 'ร้านของฉัน',
  promptpay_id text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into shop_settings (id, shop_name, promptpay_id)
values ('main', 'Poop-pup shop', '0633272166')
on conflict (id) do nothing;
