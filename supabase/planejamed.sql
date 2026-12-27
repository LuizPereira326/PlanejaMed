create table public.pm_study (
  user_id uuid primary key references auth.users(id) on delete cascade,
  version uuid not null default gen_random_uuid(),
  payload jsonb not null check (jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 16777216),
  updated_at timestamptz not null default now()
);
alter table public.pm_study enable row level security;
revoke all on public.pm_study from anon, authenticated, public;
grant select, insert, update(payload) on public.pm_study to authenticated;
create policy pm_read on public.pm_study for select to authenticated using ((select auth.uid()) = user_id);
create policy pm_create on public.pm_study for insert to authenticated with check ((select auth.uid()) = user_id);
create policy pm_write on public.pm_study for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create function public.pm_next_version() returns trigger language plpgsql security invoker set search_path='' as $$
begin
  new.version := gen_random_uuid();
  new.updated_at := now();
  return new;
end
$$;
revoke execute on function public.pm_next_version() from public, anon, authenticated;
create trigger pm_revision before update on public.pm_study for each row execute function public.pm_next_version();

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('pm-faces','pm-faces',false,11500000,array['application/json']);
create policy pm_faces_read on storage.objects for select to authenticated
using (bucket_id='pm-faces' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy pm_faces_add on storage.objects for insert to authenticated
with check (bucket_id='pm-faces' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy pm_faces_remove on storage.objects for delete to authenticated
using (bucket_id='pm-faces' and (storage.foldername(name))[1]=(select auth.uid())::text);
