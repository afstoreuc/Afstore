create table public.af_gamerspay_jobs (
  order_id uuid primary key,
  reference_id text not null unique,
  supplier_order_id text unique,
  game text not null check (game in ('pubg','pubg_mobile')),
  sku text not null,
  display text not null,
  player_id text not null,
  quantity integer not null check (quantity between 1 and 10),
  max_price numeric not null check (max_price > 0),
  amount_charged numeric,
  state text not null check (state in ('sending','processing','review','completed','failed','manual_release')),
  message text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.af_gamerspay_jobs enable row level security;
revoke all on public.af_gamerspay_jobs from public, anon, authenticated;
grant select on public.af_gamerspay_jobs to authenticated;
grant all on public.af_gamerspay_jobs to service_role;
create policy af_gamerspay_admin_read on public.af_gamerspay_jobs for select to authenticated using ((select public.af_manager()));

create function public.af_gamerspay_claim(p_order_id uuid,p_player_id text,p_item jsonb,p_game text,p_sku text,p_display text,p_quantity integer,p_max_price numeric)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare o public.orders%rowtype; j public.af_gamerspay_jobs%rowtype;
begin
 select * into o from public.orders where id=p_order_id for update;
 if not found or o.status<>'approved' or (o.refund_status is not null and o.refund_status<>'rejected') or o.delivered_at is not null then
  raise exception 'Order must be approved, not previously delivered or under refund.';
 end if;
 if o.player_id is distinct from p_player_id or jsonb_typeof(o.items)<>'array' or jsonb_array_length(o.items)<>1 or o.items->0 is distinct from p_item then
  raise exception 'Order changed or contains multiple items.';
 end if;
 if exists(select 1 from public.af_refund_requests where order_id=p_order_id and status not in ('rejected')) then
  raise exception 'Refund request exists. Use manual review.';
 end if;
 if exists(select 1 from public.af_gamerspay_jobs where order_id=p_order_id) then raise exception 'A Gamers Pay attempt already exists. Check status; do not send twice.'; end if;
 insert into public.af_gamerspay_jobs(order_id,reference_id,game,sku,display,player_id,quantity,max_price,state,message)
 values(p_order_id,'AFGP-'||p_order_id::text,p_game,p_sku,p_display,p_player_id,p_quantity,p_max_price,'sending','Submission started. Do not deliver manually until resolved.')
 returning * into j;
 return to_jsonb(j);
end $$;
revoke all on function public.af_gamerspay_claim(uuid,text,jsonb,text,text,text,integer,numeric) from public,anon,authenticated;
grant execute on function public.af_gamerspay_claim(uuid,text,jsonb,text,text,text,integer,numeric) to service_role;

create function public.af_gamerspay_result(p_order_id uuid,p_supplier_id text,p_state text,p_amount numeric,p_message text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare j public.af_gamerspay_jobs%rowtype; o public.orders%rowtype;
begin
 select * into o from public.orders where id=p_order_id for update;
 if not found then raise exception 'Order not found'; end if;
 select * into j from public.af_gamerspay_jobs where order_id=p_order_id for update;
 if not found then raise exception 'Gamers Pay attempt not found'; end if;
 if j.state in ('completed','failed','manual_release') then return to_jsonb(j); end if;
 if p_state not in ('processing','review','completed','failed') then raise exception 'Invalid supplier state'; end if;
 if j.supplier_order_id is not null and p_supplier_id is not null and j.supplier_order_id<>p_supplier_id then raise exception 'Supplier order mismatch'; end if;
 if p_state='completed' and coalesce(j.supplier_order_id,p_supplier_id) is null then raise exception 'Supplier order ID required'; end if;
 update public.af_gamerspay_jobs set supplier_order_id=coalesce(supplier_order_id,p_supplier_id),state=p_state,amount_charged=coalesce(p_amount,amount_charged),message=left(coalesce(p_message,''),500),updated_at=now() where order_id=p_order_id returning * into j;
 if p_state='completed' then
  update public.orders set status='delivered',delivered_at=now() where id=p_order_id and status='approved';
  if not found then raise exception 'Approved state changed; manual reconciliation required'; end if;
 end if;
 return to_jsonb(j);
end $$;
revoke all on function public.af_gamerspay_result(uuid,text,text,numeric,text) from public,anon,authenticated;
grant execute on function public.af_gamerspay_result(uuid,text,text,numeric,text) to service_role;

create function public.af_gamerspay_release(p_order_id uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare j public.af_gamerspay_jobs%rowtype;
begin
 perform 1 from public.orders where id=p_order_id for update;
 if not found then raise exception 'Order not found'; end if;
 select * into j from public.af_gamerspay_jobs where order_id=p_order_id for update;
 if not found or j.state<>'review' or j.updated_at>now()-interval '1 minute' then raise exception 'Review state must be stable before release. Check supplier history.'; end if;
 update public.af_gamerspay_jobs set state='manual_release',message='Admin confirmed supplier reconciliation. Manual delivery only; automatic retry disabled.',updated_at=now() where order_id=p_order_id returning * into j;
 return to_jsonb(j);
end $$;
revoke all on function public.af_gamerspay_release(uuid) from public,anon,authenticated;
grant execute on function public.af_gamerspay_release(uuid) to service_role;

create function af_internal.af_gamerspay_guard_order()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.af_gamerspay_jobs j where j.order_id=old.id and j.state in ('sending','processing','review')) then
  if tg_op='DELETE' then raise exception 'Gamers Pay attempt unresolved. Check supplier status before deleting.'; end if;
  if new.status is distinct from old.status or new.player_id is distinct from old.player_id or new.items is distinct from old.items or new.refund_status is distinct from old.refund_status or new.delivered_at is distinct from old.delivered_at then
   raise exception 'Gamers Pay attempt unresolved. Check supplier status before manual delivery, rejection or refund.';
  end if;
 end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end $$;
revoke all on function af_internal.af_gamerspay_guard_order() from public,anon,authenticated;
create trigger af_gamerspay_guard_order before update or delete on public.orders for each row execute function af_internal.af_gamerspay_guard_order();

create function af_internal.af_gamerspay_guard_refund()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status='completed' and (tg_op='INSERT' or old.status is distinct from new.status) then
  perform 1 from public.orders where id=new.order_id for update;
  if exists(select 1 from public.af_gamerspay_jobs j where j.order_id=new.order_id and j.state in ('sending','processing','review')) then
   raise exception 'Gamers Pay attempt unresolved. Reconcile supplier delivery before completing refund.';
  end if;
 end if;
 return new;
end $$;
revoke all on function af_internal.af_gamerspay_guard_refund() from public,anon,authenticated;
create trigger af_gamerspay_guard_refund before insert or update of status on public.af_refund_requests for each row execute function af_internal.af_gamerspay_guard_refund();