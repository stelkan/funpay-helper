-- ============================================================================
-- FunPay Helper v3.2.3 — Supabase Club Chat, Online Presence & Public Profiles
-- Запустите весь этот скрипт один раз в Supabase -> SQL Editor -> New Query
--
-- ВАЖНО: перед запуском замените 'CHANGE_ME_ADMIN_SECRET_2026' и FunPay ID
-- внизу на свои значения.
-- ============================================================================

-- 1. Таблица профилей пользователей FunPay Helper
create table if not exists public.club_profiles (
  funpay_id    bigint primary key,
  nickname     text not null,
  avatar_url   text not null default '',
  role         text not null default 'member' check (role in ('admin', 'mod', 'member')),
  status_mode  text not null default 'online' check (status_mode in ('online', 'afk', 'dnd', 'hidden')),
  status_text  text not null default '',
  nick_color   text not null default 'default',
  nick_font    text not null default 'default',
  nick_effect  text not null default 'none',
  custom_badge text not null default 'bolt',
  tg_verified  boolean not null default false,
  tg_user_id   bigint,
  banner_url   text not null default '',
  banner_pos_y integer not null default 50,
  is_banned    boolean not null default false,
  last_seen    timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists idx_club_profiles_last_seen on public.club_profiles (last_seen desc);
create index if not exists idx_club_profiles_nick_lower on public.club_profiles (lower(nickname));

-- 2. Таблица сообщений закрытого чата Клуба
create table if not exists public.club_messages (
  id            bigserial primary key,
  funpay_id     bigint not null references public.club_profiles(funpay_id) on delete cascade,
  nickname      text not null,
  avatar_url    text not null default '',
  role          text not null default 'member',
  nick_color    text not null default 'default',
  nick_font     text not null default 'default',
  nick_effect   text not null default 'none',
  custom_badge  text not null default 'bolt',
  reply_to_id   bigint,
  reply_author  text not null default '',
  reply_snippet text not null default '',
  body          text not null,
  is_deleted    boolean not null default false,
  created_at    timestamptz not null default now()
);

create index if not exists idx_club_messages_created on public.club_messages (created_at desc);

-- 3. Приватная таблица секрета администратора (недоступна для чтения через anon key!)
create table if not exists public.club_admin_secrets (
  funpay_id   bigint primary key,
  secret_hash text not null
);

-- 4. Приватная таблица токенов сессий (защита от подмены funpay_id / ника!)
create table if not exists public.club_profile_tokens (
  funpay_id   bigint primary key references public.club_profiles(funpay_id) on delete cascade,
  token       text not null,
  updated_at  timestamptz not null default now()
);

-- 5. Включаем Row Level Security (RLS)
alter table public.club_profiles enable row level security;
alter table public.club_messages enable row level security;
alter table public.club_admin_secrets enable row level security;
alter table public.club_profile_tokens enable row level security;

-- Разрешаем публичное чтение профилей и неудалённых сообщений
drop policy if exists "Public read club_profiles" on public.club_profiles;
create policy "Public read club_profiles"
  on public.club_profiles for select
  using (status_mode <> 'hidden' and is_banned = false);

drop policy if exists "Public read club_messages" on public.club_messages;
create policy "Public read club_messages"
  on public.club_messages for select
  using (is_deleted = false);

-- Полностью закрываем приватные таблицы от чтения/записи через anon key
drop policy if exists "No direct access to admin secrets" on public.club_admin_secrets;
create policy "No direct access to admin secrets"
  on public.club_admin_secrets for all
  using (false) with check (false);

drop policy if exists "No direct access to profile tokens" on public.club_profile_tokens;
create policy "No direct access to profile tokens"
  on public.club_profile_tokens for all
  using (false) with check (false);

-- Удаляем старые сигнатуры RPC перед обновлением
drop function if exists public.club_upsert_profile(bigint, text, text, text, text, text, text, text, text, integer);
drop function if exists public.club_upsert_profile(bigint, text, text, text, text, text, text, text, text, integer, text, text);
drop function if exists public.club_send_message(bigint, text, bigint, text, text);

-- 6. RPC: Регистрация / обновление профиля (с защитой session_token + admin_secret + TG perks)
create or replace function public.club_upsert_profile(
  p_funpay_id     bigint,
  p_nickname      text,
  p_avatar_url    text default '',
  p_status_mode   text default 'online',
  p_status_text   text default '',
  p_nick_color    text default 'default',
  p_nick_font     text default 'default',
  p_nick_effect   text default 'none',
  p_banner_url    text default '',
  p_banner_pos_y  integer default 50,
  p_session_token text default '',
  p_admin_secret  text default '',
  p_custom_badge  text default 'bolt'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clean_nick   text := left(trim(coalesce(p_nickname, '')), 40);
  v_clean_avatar text := left(trim(coalesce(p_avatar_url, '')), 300);
  v_clean_status text := left(trim(coalesce(p_status_text, '')), 60);
  v_clean_banner text := left(trim(coalesce(p_banner_url, '')), 500);
  v_clean_token  text := left(trim(coalesce(p_session_token, '')), 128);
  v_mode         text := case when p_status_mode in ('online','afk','dnd','hidden') then p_status_mode else 'online' end;
  v_effect       text := left(coalesce(p_nick_effect, 'none'), 24);
  v_badge        text := left(coalesce(p_custom_badge, 'bolt'), 24);
  v_role         text := 'member';
  v_is_admin_id  boolean := false;
  v_admin_ok     boolean := false;
  v_existing_tok text := null;
  v_tg_verified  boolean := false;
  v_banned       boolean := false;
begin
  if p_funpay_id is null or p_funpay_id <= 0 or length(v_clean_nick) < 2 then
    return jsonb_build_object('ok', false, 'error', 'invalid_identity');
  end if;

  if length(v_clean_token) < 16 then
    return jsonb_build_object('ok', false, 'error', 'invalid_token');
  end if;

  select exists (
    select 1 from public.club_admin_secrets where funpay_id = p_funpay_id
  ) into v_is_admin_id;

  select token into v_existing_tok
  from public.club_profile_tokens
  where funpay_id = p_funpay_id;

  select coalesce(tg_verified, false) into v_tg_verified
  from public.club_profiles
  where funpay_id = p_funpay_id;

  if v_is_admin_id then
    v_role := 'admin';
    v_tg_verified := true;
    if trim(coalesce(p_admin_secret, '')) <> '' then
      select exists (
        select 1 from public.club_admin_secrets
        where funpay_id = p_funpay_id and secret_hash = trim(p_admin_secret)
      ) into v_admin_ok;
    end if;

    -- Аккаунт создателя защищён: требуется либо подтверждённый токен, либо admin_secret
    if not v_admin_ok and (v_existing_tok is null or v_existing_tok <> v_clean_token) then
      return jsonb_build_object('ok', false, 'error', 'admin_auth_required');
    end if;
  else
    -- Обычный аккаунт: после привязки токена никто другой не сможет подменить этот funpay_id
    if v_existing_tok is not null and v_existing_tok <> v_clean_token then
      return jsonb_build_object('ok', false, 'error', 'token_mismatch');
    end if;
  end if;

  -- Серверная проверка бонусов за подписку на Telegram
  if v_badge not in ('bolt', 'fire', 'gem', 'rocket', 'alien', 'star') then
    v_badge := 'bolt';
  end if;
  if not v_tg_verified then
    if v_effect in ('rainbow', 'fire', 'glitch') then
      v_effect := 'none';
    end if;
    v_badge := 'bolt';
  end if;

  -- Санитизация аватара (только FunPay или стандартный /img/)
  if v_clean_avatar <> '' and not (
    v_clean_avatar ~ '^/img/[A-Za-z0-9/_\.\-]+$'
    or v_clean_avatar ~ '^https://(sfunpay\.com|funpay\.com)/[^\s"''<>()]+$'
  ) then
    v_clean_avatar := '/img/layout/avatar.png';
  end if;

  -- Санитизация баннера (только theme:<id> или безопасный https:// без спецсимволов CSS)
  if v_clean_banner <> '' and not (
    v_clean_banner ~ '^theme:[a-z0-9_\-]+$'
    or v_clean_banner ~ '^https://[^\s"''<>()\\]+$'
  ) then
    v_clean_banner := '';
  end if;

  insert into public.club_profiles (
    funpay_id, nickname, avatar_url, role, status_mode, status_text,
    nick_color, nick_font, nick_effect, custom_badge, tg_verified,
    banner_url, banner_pos_y, last_seen, updated_at
  )
  values (
    p_funpay_id, v_clean_nick, v_clean_avatar, v_role, v_mode, v_clean_status,
    left(coalesce(p_nick_color, 'default'), 24),
    left(coalesce(p_nick_font, 'default'), 24),
    v_effect, v_badge, v_tg_verified,
    v_clean_banner,
    greatest(0, least(100, coalesce(p_banner_pos_y, 50))),
    now(), now()
  )
  on conflict (funpay_id) do update set
    nickname     = excluded.nickname,
    avatar_url   = excluded.avatar_url,
    role         = case when club_profiles.role = 'mod' then 'mod' else v_role end,
    status_mode  = excluded.status_mode,
    status_text  = excluded.status_text,
    nick_color   = excluded.nick_color,
    nick_font    = excluded.nick_font,
    nick_effect  = excluded.nick_effect,
    custom_badge = excluded.custom_badge,
    tg_verified  = case when v_role = 'admin' then true else club_profiles.tg_verified end,
    banner_url   = excluded.banner_url,
    banner_pos_y = excluded.banner_pos_y,
    last_seen    = now(),
    updated_at   = now()
  returning is_banned, role, tg_verified into v_banned, v_role, v_tg_verified;

  insert into public.club_profile_tokens (funpay_id, token, updated_at)
  values (p_funpay_id, v_clean_token, now())
  on conflict (funpay_id) do update set
    token      = excluded.token,
    updated_at = now();

  return jsonb_build_object(
    'ok', true,
    'role', v_role,
    'is_banned', v_banned,
    'tg_verified', coalesce(v_tg_verified, false)
  );
end;
$$;

-- 7. RPC: Отправка сообщения в чат Клуба (проверка токена + антиспам 4 сек + проверка бана)
create or replace function public.club_send_message(
  p_funpay_id     bigint,
  p_body          text,
  p_reply_to_id   bigint default null,
  p_reply_author  text default '',
  p_reply_snippet text default '',
  p_session_token text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prof      public.club_profiles%rowtype;
  v_body      text := trim(coalesce(p_body, ''));
  v_token     text := left(trim(coalesce(p_session_token, '')), 128);
  v_last_msg  timestamptz;
  v_new_id    bigint;
begin
  if p_funpay_id is null or p_funpay_id <= 0 then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;

  if length(v_body) < 1 or length(v_body) > 500 then
    return jsonb_build_object('ok', false, 'error', 'invalid_length');
  end if;

  if not exists (
    select 1 from public.club_profile_tokens
    where funpay_id = p_funpay_id and token = v_token
  ) then
    return jsonb_build_object('ok', false, 'error', 'invalid_token');
  end if;

  select * into v_prof from public.club_profiles where funpay_id = p_funpay_id;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'profile_not_synced');
  end if;

  if v_prof.is_banned then
    return jsonb_build_object('ok', false, 'error', 'banned');
  end if;

  -- Серверный антиспам: не чаще 1 сообщения раз в 4 секунды (кроме админа)
  if v_prof.role <> 'admin' then
    select max(created_at) into v_last_msg
    from public.club_messages
    where funpay_id = p_funpay_id;

    if v_last_msg is not null and (now() - v_last_msg) < interval '4 seconds' then
      return jsonb_build_object('ok', false, 'error', 'rate_limited');
    end if;
  end if;

  insert into public.club_messages (
    funpay_id, nickname, avatar_url, role, nick_color, nick_font, nick_effect, custom_badge,
    reply_to_id, reply_author, reply_snippet, body
  )
  values (
    v_prof.funpay_id, v_prof.nickname, v_prof.avatar_url, v_prof.role,
    v_prof.nick_color, v_prof.nick_font, v_prof.nick_effect, coalesce(v_prof.custom_badge, 'bolt'),
    p_reply_to_id,
    left(trim(coalesce(p_reply_author, '')), 40),
    left(trim(coalesce(p_reply_snippet, '')), 90),
    v_body
  )
  returning id into v_new_id;

  update public.club_profiles set last_seen = now() where funpay_id = p_funpay_id;

  delete from public.club_messages
  where id in (
    select id from public.club_messages
    order by created_at desc
    offset 600
  );

  return jsonb_build_object('ok', true, 'id', v_new_id);
end;
$$;

-- 8. RPC: Модерация (удалить сообщение или забанить/разбанить пользователя — только с admin secret)
create or replace function public.club_moderate(
  p_admin_id     bigint,
  p_admin_secret text,
  p_action       text,
  p_message_id   bigint default null,
  p_target_id    bigint default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.club_admin_secrets
    where funpay_id = p_admin_id and secret_hash = p_admin_secret
  ) then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;

  if p_action = 'delete_message' and p_message_id is not null then
    update public.club_messages set is_deleted = true where id = p_message_id;
    return jsonb_build_object('ok', true, 'action', 'deleted');
  elsif p_action = 'ban_user' and p_target_id is not null and p_target_id <> p_admin_id then
    update public.club_profiles set is_banned = true where funpay_id = p_target_id;
    update public.club_messages set is_deleted = true where funpay_id = p_target_id;
    return jsonb_build_object('ok', true, 'action', 'banned');
  elsif p_action = 'unban_user' and p_target_id is not null then
    update public.club_profiles set is_banned = false where funpay_id = p_target_id;
    return jsonb_build_object('ok', true, 'action', 'unbanned');
  end if;

  return jsonb_build_object('ok', false, 'error', 'unknown_action');
end;
$$;

-- 9. Сервисная RPC для Telegram-бота (вызов ТОЛЬКО через service_role Edge Function!)
create or replace function public.club_set_tg_verified(
  p_funpay_id  bigint,
  p_tg_user_id bigint,
  p_verified   boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_funpay_id is null or p_funpay_id <= 0 then
    return jsonb_build_object('ok', false, 'error', 'invalid_funpay_id');
  end if;

  insert into public.club_profiles (funpay_id, nickname, tg_verified, tg_user_id, updated_at)
  values (p_funpay_id, 'User #' || p_funpay_id::text, coalesce(p_verified, true), p_tg_user_id, now())
  on conflict (funpay_id) do update set
    tg_verified = coalesce(p_verified, true),
    tg_user_id  = coalesce(p_tg_user_id, club_profiles.tg_user_id),
    updated_at  = now();

  return jsonb_build_object('ok', true, 'funpay_id', p_funpay_id, 'tg_verified', coalesce(p_verified, true));
end;
$$;

grant execute on function public.club_upsert_profile(bigint, text, text, text, text, text, text, text, text, integer, text, text, text) to anon, authenticated;
grant execute on function public.club_send_message(bigint, text, bigint, text, text, text) to anon, authenticated;
grant execute on function public.club_moderate(bigint, text, text, bigint, bigint) to anon, authenticated;
revoke all on function public.club_set_tg_verified(bigint, bigint, boolean) from public, anon, authenticated;
grant execute on function public.club_set_tg_verified(bigint, bigint, boolean) to service_role;

-- 9. Включаем Realtime для мгновенной доставки сообщений
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'club_messages'
  ) then
    alter publication supabase_realtime add table public.club_messages;
  end if;
end $$;

-- 10. Назначаем администратора (замените на свой FunPay ID и секрет перед первым запуском)
-- insert into public.club_admin_secrets (funpay_id, secret_hash)
-- values (YOUR_FUNPAY_ID, 'CHANGE_ME_ADMIN_SECRET_2026')
-- on conflict (funpay_id) do update set secret_hash = excluded.secret_hash;
