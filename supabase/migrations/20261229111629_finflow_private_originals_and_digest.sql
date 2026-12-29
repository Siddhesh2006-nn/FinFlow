insert into storage.buckets(id,name,public,file_size_limit)
values ('finflow-originals','finflow-originals',false,3145728)
on conflict (id) do nothing;

-- Only the authorized Edge API can access this bucket; no anonymous/authenticated storage policies.
create table if not exists public.finflow_digest_keys(
 owner_id uuid primary key references auth.users(id) on delete cascade,
 token_hash text not null unique check(token_hash ~ '^[a-f0-9]{64}$'),
 created_at timestamptz not null default now()
);
alter table public.finflow_digest_keys enable row level security;
revoke all on public.finflow_digest_keys from public,anon,authenticated;
grant select,insert,update,delete on public.finflow_digest_keys to service_role;
