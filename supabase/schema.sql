-- ============================================================================
-- Multi-Trip Interactive Travel Template — Supabase PostgreSQL Schema & Seed
-- Default Seed Trip: slug = 'chongqing-2026-nov' (Default Edit PIN: 2026)
--
-- How to use:
--   1. Create a Supabase project at https://supabase.com
--   2. Open SQL Editor and run this entire script (safe / idempotent)
--   3. Copy Project URL & anon key into `.env` (see `.env.example`)
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. trips — Multi-trip master table routed via /trip/:slug
-- ----------------------------------------------------------------------------
create table if not exists public.trips (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  title_en text not null default '',
  subtitle text not null default '',
  subtitle_en text not null default '',
  destination text not null default '',
  start_date date,
  end_date date,
  default_currency text not null default 'CNY',
  home_currency text not null default 'MYR',
  exchange_rate numeric(10, 4) not null default 1.5900,
  public_fund_per_person numeric(12, 2) not null default 1000.00,
  pin_code varchar(4) not null default '2026',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint trips_pin_code_4digits check (pin_code ~ '^[0-9]{4}$')
);

-- ----------------------------------------------------------------------------
-- 2. members — Zero-registration trip participants ("Who are you?")
-- ----------------------------------------------------------------------------
create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  name text not null,
  display_name_en text not null default '',
  role text not null default 'member',
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_members_trip_sort
  on public.members (trip_id, sort_order, created_at);

-- ----------------------------------------------------------------------------
-- 3. itinerary_items — Editable timeline items per trip & day (PIN edit mode)
-- ----------------------------------------------------------------------------
create table if not exists public.itinerary_items (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  day_number integer not null,
  time_slot text not null default '',
  title text not null,
  description text not null default '',
  location_name text not null default '',
  map_query text not null default '',
  tags jsonb not null default '[]'::jsonb,
  metro_info jsonb,
  tip text not null default '',
  is_nature boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_itinerary_trip_day_sort
  on public.itinerary_items (trip_id, day_number, sort_order, created_at);

-- ----------------------------------------------------------------------------
-- 4. expenses — Shared trip expenses with payer & per-member split tracking
-- ----------------------------------------------------------------------------
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  section text not null default 'day1',
  title text not null,
  amount numeric(12, 2) not null default 0,
  unit_amount numeric(12, 2) not null default 0,
  split_mode text not null default 'total',
  currency text not null default 'CNY',
  category text not null default 'food',
  paid_by uuid references public.members(id) on delete set null,
  split_among uuid[] not null default '{}'::uuid[],
  use_pool boolean not null default false,
  note text not null default '',
  receipt_url text not null default '',
  spent_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_expenses_trip_section
  on public.expenses (trip_id, section, created_at);

-- ----------------------------------------------------------------------------
-- Automatic updated_at trigger
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_trips_updated_at on public.trips;
create trigger trg_trips_updated_at
  before update on public.trips
  for each row execute function public.set_updated_at();

drop trigger if exists trg_itinerary_updated_at on public.itinerary_items;
create trigger trg_itinerary_updated_at
  before update on public.itinerary_items
  for each row execute function public.set_updated_at();

drop trigger if exists trg_expenses_updated_at on public.expenses;
create trigger trg_expenses_updated_at
  before update on public.expenses
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Helper RPC for 4-digit PIN verification
-- ----------------------------------------------------------------------------
create or replace function public.verify_trip_pin(p_trip_id uuid, p_pin text)
returns boolean
language sql
security definer
as $$
  select exists (
    select 1
    from public.trips
    where id = p_trip_id
      and pin_code = p_pin
  );
$$;

-- ----------------------------------------------------------------------------
-- Row Level Security (RLS)
-- Open anon access scoped for zero-registration family trip sharing.
-- For commercial multi-tenant deployments, replace with signed trip tokens or
-- Supabase Auth + trip membership checks.
-- ----------------------------------------------------------------------------
alter table public.trips enable row level security;
alter table public.members enable row level security;
alter table public.itinerary_items enable row level security;
alter table public.expenses enable row level security;

drop policy if exists "trips_public_read" on public.trips;
create policy "trips_public_read" on public.trips
  for select using (true);

drop policy if exists "trips_public_update" on public.trips;
create policy "trips_public_update" on public.trips
  for update using (true) with check (true);

drop policy if exists "members_public_all" on public.members;
create policy "members_public_all" on public.members
  for all using (true) with check (true);

drop policy if exists "itinerary_public_all" on public.itinerary_items;
create policy "itinerary_public_all" on public.itinerary_items
  for all using (true) with check (true);

drop policy if exists "expenses_public_all" on public.expenses;
create policy "expenses_public_all" on public.expenses
  for all using (true) with check (true);

-- Enable Realtime subscriptions on itinerary_items and expenses
do $$
begin
  begin
    alter publication supabase_realtime add table public.itinerary_items;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.expenses;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.members;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.trips;
  exception when duplicate_object then null;
  end;
end $$;

-- ============================================================================
-- DEFAULT SEED DATA: slug = 'chongqing-2026-nov'
-- Deterministic UUIDs make re-running this script completely idempotent.
-- ============================================================================
insert into public.trips (
  id, slug, title, title_en, subtitle, subtitle_en, destination,
  start_date, end_date, default_currency, home_currency,
  exchange_rate, public_fund_per_person, pin_code
) values (
  '11111111-1111-4111-8111-111111111101',
  'chongqing-2026-nov',
  '重庆临时之旅',
  'Chongqing Trip',
  '11月29日 – 12月6日 · 6人家庭慢游手账',
  'Nov 29 – Dec 6, 2026 · Family Trip Guide (6 Guests)',
  '重庆 Chongqing',
  '2026-11-29',
  '2026-12-06',
  'CNY',
  'MYR',
  1.5900,
  1000.00,
  '2026'
) on conflict (slug) do nothing;

-- 6 Default Family Members
insert into public.members (id, trip_id, name, display_name_en, role, sort_order) values
  ('22222222-2222-4222-8222-222222222201', '11111111-1111-4111-8111-111111111101', 'Knee（团长）', 'Knee (Lead)', 'organizer', 1),
  ('22222222-2222-4222-8222-222222222202', '11111111-1111-4111-8111-111111111101', '爸爸', 'Dad', 'member', 2),
  ('22222222-2222-4222-8222-222222222203', '11111111-1111-4111-8111-111111111101', '妈妈', 'Mom', 'member', 3),
  ('22222222-2222-4222-8222-222222222204', '11111111-1111-4111-8111-111111111101', '旅伴 A', 'Member A', 'member', 4),
  ('22222222-2222-4222-8222-222222222205', '11111111-1111-4111-8111-111111111101', '旅伴 B', 'Member B', 'member', 5),
  ('22222222-2222-4222-8222-222222222206', '11111111-1111-4111-8111-111111111101', '旅伴 C', 'Member C', 'member', 6)
on conflict (id) do nothing;

-- Seed Itinerary Items (Days 0 to 7 — matching finalized Chongqing 2026 Nov schedule)
insert into public.itinerary_items (
  id, trip_id, day_number, time_slot, title, description, location_name, map_query, tags, metro_info, tip, is_nature, sort_order
) values
  -- Day 0 (Nov 29)
  ('33333333-3333-4333-8333-333333330001', '11111111-1111-4111-8111-111111111101', 0, '20:45 起飞',
   '槟城国际机场 (PEN) → 海口美兰国际机场 T2 (HAK)',
   '搭乘海南航空 HU478 晚班机从槟城出发，飞行约 3 小时 25 分，于次日凌晨 00:10 抵达海口美兰机场 T2。办理值机时确认行李直挂重庆，海口中转无需提取行李。',
   '槟城国际机场', '槟城国际机场',
   '[{"text":"海南航空 HU478","type":"book"},{"text":"行李直挂重庆","type":"free"}]'::jsonb, null, '', false, 1),
  ('33333333-3333-4333-8333-333333330002', '11111111-1111-4111-8111-111111111101', 0, '次日 00:10 抵达',
   '海口美兰机场 T2 · 寻找转机住宿柜台路线',
   '抵达海口美兰国际机场 T2 后，按照转机指引前往海航中转住宿柜台登记并前往合作酒店休息，次日中午 12:00 搭乘 HU7271 飞往重庆江北 T3。',
   '海口美兰国际机场 T2', '海口美兰国际机场T2航站楼',
   '[{"text":"中转 11小时50分","type":"ticket"},{"text":"待上传路线截图","type":"book"}]'::jsonb, null,
   '预留位置：上传海口机场寻找中转住宿柜台的截图后，这里将更新完整图文路线指引！', false, 2),

  -- Day 1 (Nov 30)
  ('33333333-3333-4333-8333-333333330101', '11111111-1111-4111-8111-111111111101', 1, '14:15 – 16:30',
   '重庆江北机场 T3 接机 → 湖广·富山江景美宿入住休整',
   '14:15 航班落地后轻松取行李，乘包车直达解放碑「湖广·富山江景美宿」放行李并稍作休息，养足精神再开启重庆第一晚的璀璨夜景之旅！',
   '湖广·富山江景美宿', '湖广·富山江景美宿(重庆解放碑店)',
   '[{"text":"14:15 落地 T3","type":"ticket"},{"text":"入住 6 晚","type":"free"}]'::jsonb,
   '{"title":"机场备选地铁（行李较多首选包车直达）","detail":"10号线江北机场T3航站楼站 → 红土地站换乘 6号线 → 小什字站（步行约 5 分钟到民宿）。"}'::jsonb, '', false, 1),
  ('33333333-3333-4333-8333-333333330102', '11111111-1111-4111-8111-111111111101', 1, '17:30 – 19:30',
   '解放碑核心商圈漫步 & 晚餐',
   '在「八一广场」下车或从民宿旁小什字乘 1 号线 1 站至较场口，打卡重庆地标解放碑纪念碑、逛八一好吃街，并在解放碑老店悠闲享用抵达重庆的第一顿晚餐。',
   '解放碑', '重庆八一广场',
   '[{"text":"免费免预约","type":"free"}]'::jsonb,
   '{"title":"解放碑周边地铁站参考","detail":"近 1号线较场口站（距民宿小什字站仅 1 站）或 2号线临江门站。"}'::jsonb, '', false, 2),
  ('33333333-3333-4333-8333-333333330103', '11111111-1111-4111-8111-111111111101', 1, '19:30 – 23:00',
   '洪崖洞夜景 → 千厮门大桥全景',
   '从解放碑步行约 10 分钟到洪崖洞（19:30–23:00 亮灯），欣赏金碧辉煌的巴渝吊脚楼；随后从 11 楼沧白路直接走上「千厮门大桥」宽敞人行观景道，俯拍整座洪崖洞与嘉陵江夜景！',
   '洪崖洞 / 千厮门大桥', '千厮门嘉陵江大桥',
   '[{"text":"免费无需预约","type":"free"},{"text":"亮灯 19:30–23:00","type":"ticket"}]'::jsonb,
   '{"title":"看完千厮门大桥回民宿超方便","detail":"从千厮门大桥渝中桥头步行约 8–10 分钟即可回到小什字 / 湖广·富山美宿；或在大剧院站乘 6号线坐 1 站回小什字站。"}'::jsonb,
   '避坑提醒：洪崖洞所有通道均免费，无需花钱买快速通道；桥上江风偏凉记得穿外套。', false, 3),

  -- Day 2 (Dec 1)
  ('33333333-3333-4333-8333-333333330201', '11111111-1111-4111-8111-111111111101', 2, '上午 09:30–12:30',
   '重庆朝天门服装批发市场（早市最好逛）',
   '睡到自然醒吃碗热乎碗杂面，上午直奔距离民宿很近的「重庆朝天门服装批发市场」（重点逛大融汇、大正商场、金海洋一带）。冬装、外套、围巾与男女装款式全、性价比高！',
   '重庆朝天门服装批发市场', '重庆朝天门服装批发市场',
   '[{"text":"免费免预约","type":"free"},{"text":"商铺多于 15:00–16:00 打烊","type":"book"}]'::jsonb,
   '{"title":"民宿出发交通指引","detail":"从湖广·富山美宿步行约 10 分钟或打车 5 分钟直达；或小什字站乘 1号线 1 站到朝天门站（4号口出）。"}'::jsonb,
   '批发市场早市最热闹、部分档口下午 3–4 点收摊，买多了可先拿回民宿放再出门。', false, 1),
  ('33333333-3333-4333-8333-333333330202', '11111111-1111-4111-8111-111111111101', 2, '中午至下午',
   '朝天门广场 & 来福士广场（看两江交汇 · 轻松歇脚）',
   '中午顺路到旁边的「来福士广场」吹暖气吃午餐、喝茶歇脚；下午漫步「朝天门广场」，欣赏长江与嘉陵江奔腾交汇的壮阔江景。',
   '朝天门广场', '朝天门广场',
   '[{"text":"免费免预约","type":"free"},{"text":"室内商场方便歇脚","type":"free"}]'::jsonb, null, '', false, 2),
  ('33333333-3333-4333-8333-333333330203', '11111111-1111-4111-8111-111111111101', 2, '傍晚至夜间',
   '重庆两江游船 → 返回民宿（回家休息）',
   '在朝天门码头登上「重庆两江游船」（航程约 45–60 分钟），悠闲坐着赏洪崖洞、千厮门大桥、大剧院、来福士与南滨路夜景；下船后打车或慢走回民宿早睡，准备明早出发龚滩古镇！',
   '朝天门游船码头', '朝天门游船码头',
   '[{"text":"建议提前线上购票选码头","type":"book"},{"text":"次日出发龚滩古镇","type":"ticket"}]'::jsonb,
   '{"title":"下船回民宿超近","detail":"朝天门码头距湖广·富山美宿仅约 1 公里，打车 5 分钟或步行 10–12 分钟，也可乘 1号线 1 站回小什字站。"}'::jsonb,
   '夜间江面风大，务必给长辈带好防风外套与围巾；提前 30 分钟抵达检票码头。', false, 3),

  -- Day 3 (Dec 2)
  ('33333333-3333-4333-8333-333333330301', '11111111-1111-4111-8111-111111111101', 3, '上午',
   '重庆住宿包车出发 → 龚滩古镇',
   '从湖广·富山美宿舒适乘包车前往千年历史名镇「龚滩古镇」（车程约 3.5–4 小时，沿途赏渝东南山水），抵达后先办理古镇入住并稍作休整。',
   '龚滩古镇', '龚滩古镇停车场',
   '[{"text":"全程包车·轻松直达","type":"free"}]'::jsonb, null, '', true, 1),
  ('33333333-3333-4333-8333-333333330302', '11111111-1111-4111-8111-111111111101', 3, '下午',
   '龚滩码头乘船游「乌江画廊」',
   '在龚滩古镇游船码头登船，悠闲欣赏两岸青山碧水的「百里乌江画廊」，坐着看风景完全不累脚，游览结束后返回古镇码头上岸。',
   '乌江画廊', '龚滩古镇游船码头',
   '[{"text":"游船赏景不费腿","type":"free"},{"text":"往返约1–1.5小时","type":"ticket"}]'::jsonb, null, '', true, 2),
  ('33333333-3333-4333-8333-333333330303', '11111111-1111-4111-8111-111111111101', 3, '傍晚至夜间',
   '龚滩古镇青石板漫步 → 晚上住宿龚滩古镇',
   '沿着千年青石板主街慢逛土家吊脚楼、品尝地道乌江鱼，天黑后在江边悠闲欣赏古镇灯火夜景，晚上直接住宿龚滩古镇。',
   '龚滩古镇', '龚滩古镇',
   '[{"text":"夜宿龚滩古镇","type":"book"}]'::jsonb, null,
   '沿主街青石板路慢行即可，避开陡峭小巷台阶；江边夜间微凉记得添外套。', true, 3),

  -- Day 4 (Dec 3)
  ('33333333-3333-4333-8333-333333330401', '11111111-1111-4111-8111-111111111101', 4, '上午',
   '龚滩古镇包车出发 → 仙女山国家森林公园（乘小火车）',
   '早上从龚滩古镇退房出发前往武隆仙女山（车程约 2 小时），乘坐景区观光小火车漫游高山草甸与林海，不用长距离步行也能饱览美景。',
   '仙女山国家森林公园', '仙女山国家森林公园',
   '[{"text":"小火车代步省力","type":"free"},{"text":"海拔高注意防寒","type":"book"}]'::jsonb, null,
   '仙女山比重庆市区冷 6–10°C，务必穿厚羽绒服、戴围巾帽子！', true, 1),
  ('33333333-3333-4333-8333-333333330402', '11111111-1111-4111-8111-111111111101', 4, '下午',
   '武隆天生三桥（世界自然遗产）',
   '由仙女山游客接待中心统一换乘景区环保车与观光电梯下谷底，近距离欣赏天龙、青龙、黑龙三座天生石桥（淡季 16:30 停止入园）。',
   '武隆天生三桥', '武隆天生三桥',
   '[{"text":"70岁以上通常免大门票","type":"free"},{"text":"含环保车/电梯","type":"ticket"}]'::jsonb, null,
   '70岁以上长辈凭有效身份证件通常免大门票（仅需购买中转车/观光电梯费），务必随身带好证件。', true, 2),
  ('33333333-3333-4333-8333-333333330403', '11111111-1111-4111-8111-111111111101', 4, '傍晚至夜间',
   '包车返回重庆市区 → 七星岗德福火锅 → 回民宿',
   '游玩结束后乘包车返回重庆市区（车程约 2.5 小时），吃顿热乎乎的德福老火锅，饭后回解放碑湖广·富山美宿休息。',
   '德福火锅（七星岗店）', '德福火锅七星岗店',
   '[{"text":"返回重庆市区","type":"free"}]'::jsonb,
   '{"title":"吃完火锅回民宿地铁备选","detail":"近 1/10号线七星岗站，乘 1号线坐 2 站至小什字站即可回民宿。"}'::jsonb, '', false, 3),

  -- Day 5 (Dec 4)
  ('33333333-3333-4333-8333-333333330501', '11111111-1111-4111-8111-111111111101', 5, '上午 09:00–11:30',
   '石灰市菜市场（老重庆早市烟火气）→ 解放碑',
   '早上逛充满本地烟火气的「石灰市菜市场」，吃地道早点、挑应季水果或现炒手工火锅底料；随后步行约 5–8 分钟到「解放碑」逛白天商圈。',
   '石灰市菜市场 / 解放碑', '石灰市菜市场',
   '[{"text":"免费免预约","type":"free"},{"text":"本地烟火早市","type":"free"}]'::jsonb,
   '{"title":"民宿 → 石灰市菜市场 → 解放碑","detail":"小什字站乘 1号线 1 站至较场口站（步行 3 分钟即达），或打车 5 分钟直达。"}'::jsonb,
   '买多水果或特产可先送回民宿轻装再去李子坝和观音桥。', false, 1),
  ('33333333-3333-4333-8333-333333330502', '11111111-1111-4111-8111-111111111101', 5, '中午至下午 12:00–15:30',
   '2号线临江单轨 → 李子坝轻轨穿楼',
   '从解放碑旁的较场口/临江门站乘 2 号线一路贴着嘉陵江飞驰，亲身体验列车穿楼抵达「李子坝站」，下楼到观景台打卡拍照并品尝「李子坝梁山鸡」。',
   '李子坝观景台', '李子坝观景台',
   '[{"text":"免费免预约","type":"free"},{"text":"亲身体验2号线江景单轨","type":"ticket"}]'::jsonb,
   '{"title":"解放碑 → 李子坝","detail":"2号线较场口/临江门站往鱼洞方向坐 4 站（约 12 分钟）即达李子坝站。"}'::jsonb, '', false, 2),
  ('33333333-3333-4333-8333-333333330503', '11111111-1111-4111-8111-111111111101', 5, '下午至夜间 16:00–21:30',
   '观音桥商圈（北仓 → 我在重庆大屏 → 星光68水族馆 & 好吃街）',
   '打车定位「久悠茶坊」避开建新北路堵车，由上往下轻松漫游北仓文创街区、塔坪社区与「我在重庆」网红大屏，进星光68免费看大水族馆并逛好吃街。',
   '观音桥商圈', '重庆星光68广场',
   '[{"text":"一路下坡不费腿","type":"free"},{"text":"逛街美食一站搞定","type":"free"}]'::jsonb,
   '{"title":"李子坝 → 观音桥 & 回民宿指引","detail":"打车约 15 分钟到久悠茶坊，或 2号线至牛角沱换 3号线到观音桥站；晚高峰乘 3号线换 1号线回小什字。"}'::jsonb, '', false, 3),

  -- Day 6 (Dec 5)
  ('33333333-3333-4333-8333-333333330601', '11111111-1111-4111-8111-111111111101', 6, '上午 09:30–11:30',
   '白象居（经典魔幻居民楼 · 索道同框机位）',
   '从民宿步行约 8–10 分钟到达「白象居」。认准解放东路 10 楼平街入口轻松进入，在 3 号楼与 4 号楼空中连廊拍「长江索道同框」与来福士机位。',
   '白象居', '白象居',
   '[{"text":"免费免预约","type":"free"},{"text":"从10楼平街入最省力","type":"free"}]'::jsonb, null,
   '白象居为本地居民楼，请轻声参观勿打扰住户；认准解放东路平街入口免爬楼梯。', false, 1),
  ('33333333-3333-4333-8333-333333330602', '11111111-1111-4111-8111-111111111101', 6, '中午 11:30–13:00',
   '长江索道（北站 → 南站 · 空中跨江飞渡）',
   '从白象居步行 5 分钟至「长江索道北站」，乘单程索道（30 元，当天线上预约）跨江抵达南岸「长江索道南站」。',
   '长江索道北站', '长江索道北站',
   '[{"text":"当天线上预约·单程30元","type":"book"},{"text":"空中跨江体验","type":"ticket"}]'::jsonb,
   '{"title":"大雾停运或排队太长？地铁 1 站平替！","detail":"小什字站乘 6号线仅 1 站过江直达上新街站（1号口出即下浩里）。"}'::jsonb, '', false, 2),
  ('33333333-3333-4333-8333-333333330603', '11111111-1111-4111-8111-111111111101', 6, '下午 13:30–16:30',
   '下浩里老街（青砖吊脚楼 · 江景喝茶慢游）',
   '由上新街 1 号口由上往下漫游「下浩里」（连通龙门浩老街），在东水门大桥与长江映衬下喝杯盖碗茶歇脚拍照，园内配有直梯扶梯。',
   '下浩里老街', '上新街地铁站1号口',
   '[{"text":"免费免预约","type":"free"},{"text":"园内直梯扶梯省力","type":"free"}]'::jsonb, null, '', false, 3),
  ('33333333-3333-4333-8333-333333330604', '11111111-1111-4111-8111-111111111101', 6, '傍晚至夜间 17:00–21:30',
   '长嘉汇购物中心（两江交汇观景台 · 重庆告别晚餐）→ 回民宿打包',
   '前往「长嘉汇购物中心」（紧邻弹子石老街），在室外两江观景台正对来福士赏收官夜景，室内享用重庆最后一晚告别晚餐，饭后回民宿打包整理行李。',
   '长嘉汇购物中心', '长嘉汇购物公园',
   '[{"text":"两江交汇收官夜景","type":"free"},{"text":"次日 08:00 出发机场","type":"book"}]'::jsonb,
   '{"title":"下浩里 → 长嘉汇 & 返程回民宿","detail":"上新街站乘环线 2 站至弹子石站（或打车 10 分钟）；返程可环线换 6号线回小什字站。"}'::jsonb, '', false, 4),

  -- Day 7 (Dec 6)
  ('33333333-3333-4333-8333-333333330701', '11111111-1111-4111-8111-111111111101', 7, '08:00 出发',
   '民宿退房 → 包车前往重庆江北国际机场 T3 航站楼',
   '检查房间不遗漏护照、充电器、眼镜等物品，乘包车直达江北机场 T3 航站楼办理托运与值机。',
   '重庆江北国际机场 T3', '重庆江北国际机场T3航站楼',
   '[{"text":"T3 航站楼出发","type":"book"},{"text":"行李直挂槟城","type":"free"}]'::jsonb,
   '{"title":"机场备选地铁","detail":"6号线小什字站 → 红土地站换乘 10号线 → 江北机场T3航站楼站（约 45 分钟）。"}'::jsonb,
   '12月6日航班在江北机场 T3 航站楼起飞（非 T2），切勿跑错航站楼！', false, 1),
  ('33333333-3333-4333-8333-333333330702', '11111111-1111-4111-8111-111111111101', 7, '11:05 – 19:40',
   'HU7172 飞海口（T2 中转 3h15m）→ HU477 返回槟城',
   '11:05 起飞，13:15 抵达海口美兰 T2（行李直挂无需提取）；16:30 转乘 HU477，19:40 平安抵达槟城国际机场。',
   '槟城国际机场', '槟城国际机场',
   '[{"text":"19:40 抵达槟城","type":"ticket"}]'::jsonb, null, '', false, 2)
on conflict (id) do nothing;

-- Seed Pre-Trip Expenses (matching exact existing family budget)
insert into public.expenses (
  id, trip_id, section, title, amount, unit_amount, split_mode, currency, category, paid_by, split_among, use_pool, note
) values
  (
    '44444444-4444-4444-8444-444444444401',
    '11111111-1111-4111-8111-111111111101',
    'pre',
    '往返机票（6人 · 海南航空 PEN ⇄ CKG）',
    8934.00, 1489.00, 'total', 'MYR', 'flight',
    '22222222-2222-4222-8222-222222222201',
    array[
      '22222222-2222-4222-8222-222222222201'::uuid,
      '22222222-2222-4222-8222-222222222202'::uuid,
      '22222222-2222-4222-8222-222222222203'::uuid,
      '22222222-2222-4222-8222-222222222204'::uuid,
      '22222222-2222-4222-8222-222222222205'::uuid,
      '22222222-2222-4222-8222-222222222206'::uuid
    ],
    false,
    '6人往返机票总计'
  ),
  (
    '44444444-4444-4444-8444-444444444402',
    '11111111-1111-4111-8111-111111111101',
    'pre',
    '重庆住宿（湖广·富山江景美宿 6晚）',
    1968.90, 328.15, 'total', 'MYR', 'stay',
    '22222222-2222-4222-8222-222222222201',
    array[
      '22222222-2222-4222-8222-222222222201'::uuid,
      '22222222-2222-4222-8222-222222222202'::uuid,
      '22222222-2222-4222-8222-222222222203'::uuid,
      '22222222-2222-4222-8222-222222222204'::uuid,
      '22222222-2222-4222-8222-222222222205'::uuid,
      '22222222-2222-4222-8222-222222222206'::uuid
    ],
    false,
    '三居室整套民宿 11/30–12/6（6晚总计）'
  ),
  (
    '44444444-4444-4444-8444-444444444403',
    '11111111-1111-4111-8111-111111111101',
    'pre',
    '全家旅行保险',
    267.60, 44.60, 'per_person', 'MYR', 'insurance',
    '22222222-2222-4222-8222-222222222202',
    array[
      '22222222-2222-4222-8222-222222222201'::uuid,
      '22222222-2222-4222-8222-222222222202'::uuid,
      '22222222-2222-4222-8222-222222222203'::uuid,
      '22222222-2222-4222-8222-222222222204'::uuid,
      '22222222-2222-4222-8222-222222222205'::uuid,
      '22222222-2222-4222-8222-222222222206'::uuid
    ],
    false,
    '每位 RM 44.60 × 6 位'
  ),
  (
    '44444444-4444-4444-8444-444444444404',
    '11111111-1111-4111-8111-111111111101',
    'pre',
    '包车费用（2天1夜 · 龚滩古镇 & 武隆）',
    2531.00, 421.83, 'total', 'CNY', 'transport',
    '22222222-2222-4222-8222-222222222201',
    array[
      '22222222-2222-4222-8222-222222222201'::uuid,
      '22222222-2222-4222-8222-222222222202'::uuid,
      '22222222-2222-4222-8222-222222222203'::uuid,
      '22222222-2222-4222-8222-222222222204'::uuid,
      '22222222-2222-4222-8222-222222222205'::uuid,
      '22222222-2222-4222-8222-222222222206'::uuid
    ],
    true,
    '12/2–12/3 两天一夜包车总计（从公费扣除）'
  ),
  (
    '44444444-4444-4444-8444-444444444405',
    '11111111-1111-4111-8111-111111111101',
    'pre',
    '龚滩古镇住宿（12月2日 1晚）',
    535.93, 89.32, 'total', 'CNY', 'stay',
    '22222222-2222-4222-8222-222222222201',
    array[
      '22222222-2222-4222-8222-222222222201'::uuid,
      '22222222-2222-4222-8222-222222222202'::uuid,
      '22222222-2222-4222-8222-222222222203'::uuid,
      '22222222-2222-4222-8222-222222222204'::uuid,
      '22222222-2222-4222-8222-222222222205'::uuid,
      '22222222-2222-4222-8222-222222222206'::uuid
    ],
    true,
    '12月2日龚滩古镇夜宿房费（从公费扣除）'
  )
on conflict (id) do nothing;
