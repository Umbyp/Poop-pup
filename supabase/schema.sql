create table if not exists products (
  id text primary key,
  name text not null,
  description text default '',
  price numeric(10, 2) not null check (price > 0),
  image_url text default '',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists carts (
  id uuid primary key default gen_random_uuid(),
  user_id text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists cart_items (
  cart_id uuid not null references carts(id) on delete cascade,
  product_id text not null references products(id) on delete cascade,
  quantity integer not null default 1 check (quantity > 0),
  created_at timestamptz not null default now(),
  primary key (cart_id, product_id)
);

create table if not exists orders (
  id text primary key,
  user_id text not null,
  display_name text default 'LINE customer',
  total numeric(10, 2) not null check (total >= 0),
  status text not null default 'pending_payment',
  created_at timestamptz not null default now()
);

create table if not exists order_items (
  id bigserial primary key,
  order_id text not null references orders(id) on delete cascade,
  product_id text,
  name text not null,
  price numeric(10, 2) not null,
  quantity integer not null check (quantity > 0),
  subtotal numeric(10, 2) not null,
  created_at timestamptz not null default now()
);

create table if not exists shop_settings (
  id text primary key default 'main',
  shop_name text not null default 'ร้านของฉัน',
  promptpay_id text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_orders_created_at on orders(created_at desc);
create index if not exists idx_cart_items_cart_id on cart_items(cart_id);
create index if not exists idx_order_items_order_id on order_items(order_id);

insert into shop_settings (id, shop_name, promptpay_id)
values ('main', 'Poop-pup shop', '0633272166')
on conflict (id) do nothing;

insert into products (id, name, description, price, image_url, active)
values
  (
    'thai-tea',
    'ชาไทยเย็น',
    'ชาไทยหอม เข้ม หวานมันกำลังดี',
    45,
    'https://images.unsplash.com/photo-1571934811356-5cc061b6821f?auto=format&fit=crop&w=900&q=80',
    true
  ),
  (
    'matcha-latte',
    'มัทฉะลาเต้',
    'มัทฉะแท้กับนมสด รสนุ่ม',
    65,
    'https://images.unsplash.com/photo-1515823662972-da6a2e4d3002?auto=format&fit=crop&w=900&q=80',
    true
  ),
  (
    'brownie',
    'บราวนี่',
    'เนื้อหนึบ ช็อกโกแลตเข้มข้น',
    55,
    'https://images.unsplash.com/photo-1606313564200-e75d5e30476c?auto=format&fit=crop&w=900&q=80',
    true
  )
on conflict (id) do nothing;
