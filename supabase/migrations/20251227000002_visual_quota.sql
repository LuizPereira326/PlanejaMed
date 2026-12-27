-- Cota diária de imagens por conta, em UTC.
create table public.pm_visual_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  usage_day date not null,
  count integer not null check (count between 1 and 10),
  primary key (user_id, usage_day)
);
alter table public.pm_visual_usage enable row level security;
revoke all on public.pm_visual_usage from public, anon, authenticated;

create function public.pm_reserve_visual_image() returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  used integer;
begin
  if caller is null then
    return false;
  end if;
  insert into public.pm_visual_usage as usage (user_id, usage_day, count)
  values (caller, (now() at time zone 'UTC')::date, 1)
  on conflict (user_id, usage_day) do update
    set count = usage.count + 1 where usage.count < 10
  returning count into used;
  return used is not null;
end;
$$;
revoke all on function public.pm_reserve_visual_image() from public, anon;
grant execute on function public.pm_reserve_visual_image() to authenticated;
