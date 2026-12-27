-- Dedicated FinFlow owner-approved access. No user credentials or owner address in source.
create table public.finflow_access_owner (
 singleton boolean primary key default true check(singleton),
 email text not null check(email=lower(email)),
 user_id uuid references auth.users(id) on delete set null
);
create table public.finflow_access_requests (
 user_id uuid primary key references auth.users(id) on delete cascade,
 email text not null,
 status text not null default 'pending' check(status in ('pending','approved','revoked')),
 requested_at timestamptz not null default now(),
 decided_at timestamptz,
 decided_by uuid references auth.users(id) on delete set null
);
alter table public.finflow_access_owner enable row level security;
alter table public.finflow_access_requests enable row level security;
revoke all on public.finflow_access_owner,public.finflow_access_requests from public,anon,authenticated;
grant select,insert,update on public.finflow_access_owner,public.finflow_access_requests to service_role;
-- Only the verified user matching the provisioned owner address may bind the owner ID.
create function public.finflow_access_check(p_user uuid,p_email text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare address text; own public.finflow_access_owner%rowtype; result text;
begin
 address:=lower(nullif(btrim(p_email),'')); -- supplied only by the service-role Edge API after Auth verification
 if address is null then return jsonb_build_object('status','unverified','isOwner',false);end if;
 select * into own from public.finflow_access_owner where singleton for update;
 if not found then return jsonb_build_object('status','unconfigured','isOwner',false);end if;
 if address=own.email and (own.user_id is null or own.user_id=p_user) then
  if own.user_id is null then update public.finflow_access_owner set user_id=p_user where singleton;end if;
  return jsonb_build_object('status','approved','isOwner',true,'email',address);
 end if;
 if own.user_id=p_user then return jsonb_build_object('status','revoked','isOwner',false);end if;
 insert into public.finflow_access_requests as r(user_id,email) values(p_user,address)
 on conflict(user_id) do update set email=excluded.email,status=case when r.status='revoked' then 'revoked' else 'pending' end,
 requested_at=now(),decided_at=null,decided_by=null where r.email<>excluded.email;
 select r.status into result from public.finflow_access_requests r where r.user_id=p_user and r.email=address;
 return jsonb_build_object('status',coalesce(result,'pending'),'isOwner',false,'email',address);
end $$;
-- Read-only approval check for workspace writes, and acquire row lock to serialize revocation.
create function public.finflow_require_approved(p_user uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare own public.finflow_access_owner%rowtype; status text;
begin
 select * into own from public.finflow_access_owner where singleton for share;
 if not found then return false;end if;
 if own.user_id=p_user then return true;end if;
 select r.status into status from public.finflow_access_requests r where r.user_id=p_user for share;
 return coalesce(status='approved',false);
end $$;
create function public.finflow_access_list(p_user uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select 1 from public.finflow_access_owner where singleton and user_id=p_user) then raise exception 'Owner required';end if;
 return coalesce((select jsonb_agg(to_jsonb(r) order by case when r.status='pending' then 0 else 1 end,r.requested_at desc) from public.finflow_access_requests r),'[]'::jsonb);
end $$;
create function public.finflow_access_decide(p_user uuid,p_target uuid,p_email text,p_approve boolean)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v text;
begin
 if not exists(select 1 from public.finflow_access_owner where singleton and user_id=p_user) or p_user=p_target or p_approve is null then raise exception 'Owner required';end if;
 update public.finflow_access_requests r set status=case when p_approve then 'approved' else 'revoked' end,
 decided_at=now(),decided_by=p_user where r.user_id=p_target and r.email=lower(p_email)

 returning r.status into v;
 if not found then raise exception 'Refresh access requests';end if;
 return jsonb_build_object('status',v);
end $$;
-- Commit rechecks access inside the same transaction; revoked sessions cannot write.
create or replace function public.finflow_commit(p_owner uuid,p_version bigint,p_state jsonb,p_command text)
returns bigint language plpgsql security invoker set search_path='' as $$
declare v bigint;
begin
 if not public.finflow_require_approved(p_owner) then raise exception 'Access not approved';end if;
 if jsonb_typeof(p_state) is distinct from 'object' or octet_length(p_state::text)>8000000 then raise exception 'Invalid workspace state';end if;
 if p_version=0 then
  insert into public.finflow_workspaces(owner_id,state) values(p_owner,p_state)
   on conflict(owner_id) do nothing returning version into v;
 else
  update public.finflow_workspaces set state=p_state,version=version+1,updated_at=now()
   where owner_id=p_owner and version=p_version returning version into v;
 end if;
 if v is null then return null;end if;
 insert into public.finflow_command_log(owner_id,version,command) values(p_owner,v,left(p_command,100));
 return v;
end $$;
revoke all on function public.finflow_access_check(uuid,text),public.finflow_require_approved(uuid),public.finflow_access_list(uuid),public.finflow_access_decide(uuid,uuid,text,boolean),public.finflow_commit(uuid,bigint,jsonb,text) from public,anon,authenticated;
grant execute on function public.finflow_access_check(uuid,text),public.finflow_require_approved(uuid),public.finflow_access_list(uuid),public.finflow_access_decide(uuid,uuid,text,boolean),public.finflow_commit(uuid,bigint,jsonb,text) to service_role;
