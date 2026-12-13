-- ════════════════════════════════════════════════════════════════════
-- 🔒 SEGURIDAD DEL SERVIDOR (diciembre 2026) · proyecto "mi-finanzas-sync"
-- ────────────────────────────────────────────────────────────────────
-- Qué hace:
--   1. Clave de administradora (Reportes y Opiniones): después de 10 intentos
--      fallidos en 15 minutos, el servidor se bloquea 15 minutos (ni la clave
--      correcta entra mientras tanto). Los intentos van uno detrás de otro, con
--      1,5 s de espera cada uno, así que probar claves en paralelo ya no sirve.
--   2. Límites por hora en todo el servidor para que nadie infle los contadores:
--      estadísticas (stats_ping, stats_count) y celulares nuevos con avisos (push_subscribe).
-- Qué NO cambia: la app recibe lo mismo de siempre (error 400 = "Clave incorrecta"),
--   así que funciona igual en la app real y en la de pruebas. No toca datos guardados.
-- OJO: el servidor es el mismo para la app real y la de pruebas. Aplicarlo cambia
--   las dos al tiempo. Solo se aplica con la aprobación de Gato.
-- Se puede ejecutar varias veces sin dañar nada.
-- ════════════════════════════════════════════════════════════════════

-- ═══ SECCIÓN: Bloqueo de la clave de administradora ═══
create table if not exists relay.admin_guard (
  id int primary key default 1 check (id = 1),
  fails int not null default 0,
  window_start timestamptz not null default now(),
  locked_until timestamptz
);
alter table relay.admin_guard enable row level security;
insert into relay.admin_guard(id) values (1) on conflict (id) do nothing;

-- Devuelve true solo si la clave es correcta y el servidor no está bloqueado.
-- "for update" pone los intentos en fila: uno a la vez.
create or replace function relay.admin_ok(p_key text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare g relay.admin_guard; ok boolean;
begin
  select * into g from relay.admin_guard where id = 1 for update;
  if not found then
    insert into relay.admin_guard(id) values (1) on conflict (id) do nothing;
    select * into g from relay.admin_guard where id = 1 for update;
  end if;
  if g.locked_until is not null and g.locked_until > now() then return false; end if;

  select key_hash = encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex') into ok
  from relay.admin_key where id = 1;

  if coalesce(ok, false) then
    update relay.admin_guard set fails = 0, window_start = now(), locked_until = null where id = 1;
    return true;
  end if;

  if g.window_start < now() - interval '15 minutes' then
    update relay.admin_guard set fails = 1, window_start = now(), locked_until = null where id = 1;
  else
    update relay.admin_guard
      set fails = fails + 1,
          locked_until = case when fails + 1 >= 10 then now() + interval '15 minutes' else locked_until end
    where id = 1;
  end if;
  return false;
end $$;
revoke all on function relay.admin_ok(text) from public, anon, authenticated;

-- Las funciones de administradora ya no lanzan error con la clave incorrecta
-- (eso borraba el conteo de intentos). Responden 400, igual que antes para la app.
create or replace function public.stats_report(p_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare res jsonb; today date := (now() at time zone 'America/Bogota')::date;
begin
  if not relay.admin_ok(p_key) then
    perform set_config('response.status', '400', true);
    perform pg_sleep(1.5);
    return jsonb_build_object('error', 'clave incorrecta');
  end if;
  select jsonb_build_object(
    'today', today,
    'totals', (select coalesce(jsonb_object_agg(kind, s), '{}'::jsonb) from (select kind, sum(n) s from relay.stats_daily group by kind) t),
    'byPlatform', (select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'platform', platform, 'n', s)), '[]'::jsonb) from (select kind, platform, sum(n) s from relay.stats_daily group by kind, platform) t),
    'byRef', (select coalesce(jsonb_agg(jsonb_build_object('ref', ref, 'kind', kind, 'n', s)), '[]'::jsonb) from (select ref, kind, sum(n) s from relay.stats_daily where ref <> '' and kind in ('first_open','install') group by ref, kind) t),
    'daily', (select coalesce(jsonb_agg(jsonb_build_object('day', day, 'kind', kind, 'mode', mode, 'n', s) order by day), '[]'::jsonb) from (select day, kind, mode, sum(n) s from relay.stats_daily where day > today - 31 group by day, kind, mode) t),
    'households', (select count(*) from relay.rooms where last_seen > now() - interval '30 days')
  ) into res;
  return res;
end $$;

create or replace function public.feedback_list(p_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not relay.admin_ok(p_key) then
    perform set_config('response.status', '400', true);
    perform pg_sleep(1.5);
    return jsonb_build_object('error', 'clave incorrecta');
  end if;
  return coalesce((select jsonb_agg(to_jsonb(f) order by f.created_at desc) from (select * from relay.feedback order by created_at desc limit 1000) f), '[]'::jsonb);
end $$;

create or replace function public.feedback_mark(p_key text, p_id bigint, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not relay.admin_ok(p_key) then
    perform set_config('response.status', '400', true);
    perform pg_sleep(1.5);
    return;
  end if;
  update relay.feedback set status = p_status where id = p_id;
end $$;

-- ═══ SECCIÓN: Límites por hora ═══
create table if not exists relay.rate_hourly (
  bucket text not null,
  hour timestamptz not null,
  n int not null default 0,
  primary key (bucket, hour)
);
alter table relay.rate_hourly enable row level security;

-- Suma 1 al contador de esta hora. Devuelve false si ya se llegó al límite.
create or replace function relay.rate_take(p_bucket text, p_limit int)
returns boolean language plpgsql security definer set search_path = '' as $$
declare h timestamptz := date_trunc('hour', now()); v int;
begin
  insert into relay.rate_hourly(bucket, hour, n) values (p_bucket, h, 1)
  on conflict (bucket, hour) do update set n = relay.rate_hourly.n + 1
  where relay.rate_hourly.n < p_limit
  returning n into v;
  if v = 1 then delete from relay.rate_hourly where hour < now() - interval '2 days'; end if;  -- limpieza
  return v is not null;
end $$;
revoke all on function relay.rate_take(text, int) from public, anon, authenticated;

-- Estadísticas: hoy llegan unas 50 al día; el límite deja muchísimo margen.
create or replace function public.stats_ping(p_kind text, p_ref text, p_platform text, p_mode text)
returns void language plpgsql security definer set search_path = '' as $$
declare d date := (now() at time zone 'America/Bogota')::date;
begin
  -- Solo se aceptan los valores que envía la app (nada de texto libre)
  if p_kind not in ('first_open', 'install', 'active') then return; end if;
  if p_platform not in ('android', 'ios', 'desktop', 'otro') then return; end if;
  if p_mode not in ('app', 'web') then return; end if;
  if coalesce(p_ref, '') <> '' and p_ref !~ '^[a-z0-9]{8}$' then p_ref := ''; end if;
  if not relay.rate_take('stats_ping', 1000) then return; end if;
  insert into relay.stats_daily(day, kind, ref, platform, mode, n)
  values (d, p_kind, coalesce(p_ref, ''), p_platform, p_mode, 1)
  on conflict (day, kind, ref, platform, mode) do update set n = relay.stats_daily.n + 1
  where relay.stats_daily.n < 200000;
end $$;

create or replace function public.stats_count(p_kind text, p_n integer, p_platform text, p_mode text)
returns void language plpgsql security definer set search_path = '' as $$
declare d date := (now() at time zone 'America/Bogota')::date;
begin
  if p_kind not in ('items','gastos') then return; end if;
  if p_platform not in ('android','ios','desktop','otro') then return; end if;
  if p_mode not in ('app','web') then return; end if;
  if p_n is null or p_n < 1 then return; end if;
  if p_n > 500 then p_n := 500; end if;
  if not relay.rate_take('stats_count', 1000) then return; end if;
  insert into relay.stats_daily(day, kind, ref, platform, mode, n) values (d, p_kind, '', p_platform, p_mode, p_n)
  on conflict (day, kind, ref, platform, mode) do update set n = relay.stats_daily.n + excluded.n where relay.stats_daily.n < 2000000;
end $$;

-- Avisos: actualizar un celular que ya está inscrito no tiene límite;
-- inscribir celulares nuevos, máximo 100 por hora en todo el servidor.
create or replace function public.push_subscribe(p_endpoint text, p_p256dh text, p_auth text, p_env text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_env not in ('real','pruebas') then return; end if;
  if p_endpoint is null or p_endpoint not like 'https://%' or length(p_endpoint) >= 1000 then return; end if;
  if length(coalesce(p_p256dh,'')) not between 20 and 199 or length(coalesce(p_auth,'')) not between 8 and 99 then return; end if;
  if not exists (select 1 from relay.push_subs where endpoint = p_endpoint)
     and not relay.rate_take('push_new', 100) then return; end if;
  insert into relay.push_subs(endpoint,p256dh,auth,env) values (p_endpoint,p_p256dh,p_auth,p_env)
  on conflict (endpoint) do update set p256dh=excluded.p256dh, auth=excluded.auth, env=excluded.env, seen_at=now();
end $$;

-- ═══ SECCIÓN: Limpieza de permisos (13 dic 2026) ═══
-- Las funciones y tablas internas (esquema relay) solo las usa el propio servidor.
revoke all on function relay.sync_cleanup() from public, anon, authenticated;
revoke all on table relay.admin_guard, relay.rate_hourly from public, anon, authenticated;

-- Borrar un hogar: solo con un código de hogar con el formato correcto.
create or replace function public.sync_delete_room(p_room text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_room is null or p_room !~ '^[0-9a-f]{64}$' then raise exception 'room inválido'; end if;
  delete from relay.rooms where room = p_room;
end $$;

-- ═══ SECCIÓN: Conteos de uso (13 dic 2026) ═══
-- stats_count enviaba 'items' y 'gastos', pero la tabla solo aceptaba
-- first_open/install/active, así que esos conteos nunca se guardaban. No borra nada.
alter table relay.stats_daily drop constraint if exists stats_daily_kind_check;
alter table relay.stats_daily add constraint stats_daily_kind_check check (kind = any (array['first_open','install','active','items','gastos']));
