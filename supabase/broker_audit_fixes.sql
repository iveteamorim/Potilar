begin;

do $migration$
declare
  ddl text;
  import_gate constant text := 'perform 1 from public.launch_broker_imports where broker_id = p_broker;';
  approval_gate constant text := 'select 1 from public.launch_broker_imports where broker_id = new.owner_id';
  capacity_gate constant text := 'if exists (select 1 from public.launch_broker_imports where broker_id = new.owner_id) then';
  active_trial constant text := ' and (trial_expires_at is null or trial_expires_at > statement_timestamp())';
begin
  ddl := pg_get_functiondef('public.import_launch_broker_listings(uuid,jsonb)'::regprocedure);
  if strpos(ddl, 'managed_launch_import_expiry') = 0 then
    if strpos(ddl, import_gate) = 0 then
      raise exception 'Unexpected import_launch_broker_listings definition';
    end if;
    execute replace(ddl, import_gate,
      '/* managed_launch_import_expiry */
      if exists (select 1 from public.launch_broker_imports
        where broker_id = p_broker and trial_expires_at <= statement_timestamp()) then
        return null;
      end if;
      ' || import_gate);
  end if;

  ddl := pg_get_functiondef('public.guard_launch_listing_approval()'::regprocedure);
  if strpos(ddl, 'managed_launch_approval_expiry') = 0 then
    if strpos(ddl, approval_gate) = 0 then
      raise exception 'Unexpected guard_launch_listing_approval definition';
    end if;
    execute replace(ddl, approval_gate,
      approval_gate || active_trial || ' /* managed_launch_approval_expiry */');
  end if;

  ddl := pg_get_functiondef('public.validate_listing_security()'::regprocedure);
  if strpos(ddl, 'managed_launch_capacity_expiry') = 0 then
    if strpos(ddl, capacity_gate) = 0 then
      raise exception 'Unexpected validate_listing_security definition';
    end if;
    execute replace(ddl, capacity_gate,
      'if exists (' || approval_gate || active_trial || ') then /* managed_launch_capacity_expiry */');
  end if;
end
$migration$;

-- Prioritize unread notices so marking one as read makes room for older notices.
do $migration$
declare
  ddl text := pg_get_functiondef('public.get_broker_notifications(integer)'::regprocedure);
  marker constant text := 'order by at desc, id limit';
begin
  if strpos(ddl, 'order by read, at desc, id limit') = 0 then
    if strpos(ddl, marker) = 0 then raise exception 'Unexpected get_broker_notifications definition'; end if;
    execute replace(replace(ddl, marker, 'order by read, at desc, id limit'),
      'order by n.at desc, n.id', 'order by n.read, n.at desc, n.id');
  end if;
end
$migration$;

commit;
