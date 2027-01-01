alter table public.af_game_packs add column fixed_sale_price integer check (fixed_sale_price>0), add column fixed_sale_end timestamptz, add column fixed_sale_gift_uc integer not null default 0 check (fixed_sale_gift_uc>=0);
CREATE OR REPLACE FUNCTION public.af_cart_quote(p_code text, p_cart jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 invited boolean:=public.af_welcome_eligible(auth.uid());
 bonus int:=(case when invited then 5 else 0 end)+(case when public.af_comment_eligible(auth.uid()) then 2 else 0 end);
 credit numeric:=0; available numeric:=0;
 c text:=upper(trim(coalesce(p_code,''))); d public.af_promos; p public.af_game_packs;
 x jsonb; g text; qty int; full_amount numeric:=0; qualified numeric:=0; saving numeric:=0;
 me uuid:=auth.uid(); personal numeric:=0; flash numeric:=0; flash_ids uuid[]:='{}'; why text:=''; all_ids uuid[]:='{}';
 good uuid[]:='{}'; lines jsonb:='[]'; line jsonb;
begin
 if jsonb_typeof(p_cart) is distinct from 'array' or coalesce(jsonb_array_length(p_cart),0) not between 1 and 100 then raise exception 'Invalid cart'; end if;
 if exists(select 1 from public.af_design where maintenance) then raise exception 'Store maintenance. Orders paused.';end if;
 if exists(select 1 from public.af_customer_flags where user_id=me and blocked) then raise exception 'Orders paused for this account. Contact support.';end if;
 select a.personal into personal from public.af_customer_flags a where user_id=me;
 if c<>'' then
 select * into d from public.af_promos where code=c and active and (expires is null or expires >= (now() at time zone 'Asia/Karachi')::date);
 if not found then raise exception 'Promo code invalid ya expire ho gaya hai.';end if;
 if invited and d.code='AFUC5' and d.percent=5 then raise exception 'Ye promo doosri purchase se use karein. Pehli purchase ka discount automatic hai.';end if;
 if (d.per_user is not null or d.new_only or cardinality(d.allowed_users)>0) and (me is null or coalesce(auth.jwt()->>'is_anonymous','false')='true') then raise exception 'Is code ke liye pehle email verify karein.';end if;
 if cardinality(d.allowed_users)>0 and not(me=any(d.allowed_users)) then raise exception 'Code not available for this account.';end if;
 if d.new_only and exists(select 1 from public.orders where user_id=me and status<>'rejected') then raise exception 'Sirf pehle order par valid hai.';end if;
 if d.max_uses is not null and (select count(*) from public.af_ledger l join public.orders o on o.id=l.order_id where l.promo_id=d.id and o.status<>'rejected')>=d.max_uses then raise exception 'Promo limit reached.';end if;
 if d.per_user is not null and (select count(*) from public.af_ledger l join public.orders o on o.id=l.order_id where l.promo_id=d.id and l.client=me and o.status<>'rejected')>=d.per_user then raise exception 'Account promo limit reached.';end if;
 end if;
 for x in select value from jsonb_array_elements(p_cart) loop
 select * into p from public.af_game_packs where id=(x->>'id')::uuid and active;
 if not found or (g is not null and g<>p.game) or coalesce(x->>'qty','') !~ '^[1-9][0-9]{0,2}$' then raise exception 'Package unavailable. Refresh store.';end if;
 g:=p.game;qty:=(x->>'qty')::int;
 if not exists(select 1 from public.af_games where game=g and mode='live') then raise exception 'Game orders paused.';end if;
 all_ids:=array_append(all_ids,p.id);
 if p.sale_end>now() and p.sale_pct>0 then flash:=flash+case when p.fixed_sale_end=p.sale_end and p.fixed_sale_price between 1 and p.price then (p.price-p.fixed_sale_price)::numeric*qty else round(p.price::numeric*qty*p.sale_pct/100) end;flash_ids:=array_append(flash_ids,p.id);end if;
 full_amount:=full_amount+p.price::numeric*qty;
 if c<>'' and (p.game=any(d.games) or p.id=any(d.pack_ids)) then
 good:=array_append(good,p.id);qualified:=qualified+p.price::numeric*qty;
 end if;
 line:=jsonb_build_object('name',case when g='PUBG Mobile' then p.label else g||' - '||p.label end,'qty',qty,'unit_price',p.price,'line_total',p.price::numeric*qty);
 if g<>'PUBG Mobile' then line:=line||jsonb_build_object('game',g,'label',p.label);end if;
 if g='PUBG Mobile' and p.sale_end>now() and p.sale_pct>0 and p.fixed_sale_end=p.sale_end and p.fixed_sale_price between 1 and p.price and ((p.label='300 UC Pack' and p.fixed_sale_gift_uc=25) or (p.label='600 UC Pack' and p.fixed_sale_gift_uc=60)) then
 line:=line||jsonb_build_object('gift_uc',p.fixed_sale_gift_uc,'delivery_uc',case p.label when '300 UC Pack' then 300 else 600 end+p.fixed_sale_gift_uc);
 end if;
 lines:=lines||jsonb_build_array(line);
 end loop;
 if c<>'' then
 if qualified=0 then raise exception 'Is game ya selected packs par ye code apply nahi hota.';end if;
 if full_amount<d.minimum then raise exception 'Minimum order Rs. %',d.minimum;end if;
 saving:=least(full_amount-1,round(qualified*d.percent/100),floor(d.cap));why:='Promo';
 if saving<1 and not (d.percent=0 and exists(select 1 from af_reseller_private.shops s where s.promo_id=d.id and s.state='active' and s.customer_discount=0)) then raise exception 'Discount Rs. 1 se kam hai.';end if;
 end if;
 if flash>saving then saving:=least(full_amount-1,flash);good:=flash_ids;why:='Flash sale';c:='';end if;
 if round(full_amount*personal/100)>saving then saving:=least(full_amount-1,round(full_amount*personal/100));good:=all_ids;why:='Personal discount';c:='';end if;
 if bonus>0 and round(full_amount*bonus/100)>saving then
 saving:=least(full_amount-1,round(full_amount*bonus/100));good:=all_ids;
 why:=case bonus when 7 then 'Invite + comment 7%' when 5 then 'Friend invite 5%' else 'Comment 2%' end;c:='';
 end if;
 available:=case when coalesce(auth.jwt()->>'is_anonymous','false')='true' then 0 else public.af_balance(me) end;
 credit:=least(available,full_amount-saving);
 saving:=saving+credit;
 return jsonb_build_object('balance',available,'credit',credit,'reason',why,'game',g,'items',lines,'eligible',good,'subtotal',full_amount,'discount',saving,'total',full_amount-saving,'code',c);
end;$function$
;