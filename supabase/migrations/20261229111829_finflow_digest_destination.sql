create table if not exists public.finflow_digest_destinations(
 owner_id uuid primary key references auth.users(id) on delete cascade,
 recipient text not null check(length(recipient) between 5 and 254 and recipient ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')
);
alter table public.finflow_digest_destinations enable row level security;
revoke all on public.finflow_digest_destinations from public,anon,authenticated;
grant select,insert,update on public.finflow_digest_destinations to service_role;
