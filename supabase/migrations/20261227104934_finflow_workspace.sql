-- Dedicated FinFlow project only. Browser roles have no direct writes.
create table public.finflow_workspaces(
 owner_id uuid primary key references auth.users(id) on delete cascade,
 version bigint not null default 1 check(version>0),
 state jsonb not null check(jsonb_typeof(state)='object'),
 updated_at timestamptz not null default now()
);
alter table public.finflow_workspaces enable row level security;
revoke all on public.finflow_workspaces from public, anon, authenticated;
grant select,insert,update on public.finflow_workspaces to service_role;
create table public.finflow_command_log (
 id bigint generated always as identity primary key,
 owner_id uuid not null references auth.users(id) on delete cascade,
 version bigint not null,
 command text not null,
 at timestamptz not null default now(),
 unique(owner_id,version)
);
alter table public.finflow_command_log enable row level security;
revoke all on public.finflow_command_log from public,anon,authenticated;
grant select,insert on public.finflow_command_log to service_role;
grant usage,select on sequence public.finflow_command_log_id_seq to service_role;
create or replace function public.finflow_commit(p_owner uuid,p_version bigint,p_state jsonb,p_command text)
returns bigint language plpgsql security invoker set search_path='' as $$
declare v bigint;
begin
 if jsonb_typeof(p_state) is distinct from 'object' or octet_length(p_state::text)>8000000 then raise exception 'Invalid workspace state'; end if;
 if p_version=0 then
  insert into public.finflow_workspaces(owner_id,state) values(p_owner,p_state)
   on conflict(owner_id) do nothing returning version into v;
 else
  update public.finflow_workspaces set state=p_state,version=version+1,updated_at=now()
   where owner_id=p_owner and version=p_version returning version into v;
 end if;
 if v is null then return null; end if;
 insert into public.finflow_command_log(owner_id,version,command) values(p_owner,v,left(p_command,100));
 return v;
end $$;
revoke all on function public.finflow_commit(uuid,bigint,jsonb,text) from public,anon,authenticated;
grant execute on function public.finflow_commit(uuid,bigint,jsonb,text) to service_role;
