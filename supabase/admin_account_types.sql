-- Extend only the agency branch of the installed trigger, retaining existing exceptions.
do $patch$
declare
  source_sql text := pg_get_functiondef('public.validate_profile_security()'::regprocedure);
  agency text := 'elsif new.account_type = ''imobiliaria'' then';
  personal text := 'elsif new.account_type = ''particular'' then';
  body text;
  cnpj text := 'if not public.is_valid_cnpj(new.advertiser_document)';
  creci text := $check$if length(trim(coalesce(new.creci, ''))) < 3$check$;
  managed text := $condition$coalesce(auth.role(), '') = 'service_role'
    and new.role = 'owner'
    and exists (
      select 1 from auth.users u where u.id = new.id
        and u.email ~ '^corretor\.[a-f0-9]{12}@acesso\.potilar\.com\.br$'
        and u.raw_user_meta_data -> 'admin_corretor' = 'true'::jsonb
        and u.raw_user_meta_data ->> 'account_type' = 'imobiliaria'
    )$condition$;
begin
  if strpos(source_sql, 'managed_agency_documents') > 0 then return; end if;
  if strpos(source_sql, 'managed_broker_documents') = 0
     or cardinality(string_to_array(source_sql, agency)) <> 2
     or strpos(source_sql, personal) <= strpos(source_sql, agency) then
    raise exception 'Unexpected profile validator. No changes applied.';
  end if;
  body := split_part(split_part(source_sql, agency, 2), personal, 1);
  if cardinality(string_to_array(body, cnpj)) <> 2
     or cardinality(string_to_array(body, creci)) <> 2 then
    raise exception 'Unexpected agency checks. No changes applied.';
  end if;
  source_sql := replace(source_sql, agency || body || personal,
    agency || replace(replace(body,
      cnpj, cnpj || ' /* managed_agency_documents */ and not (new.advertiser_document is null and ' || managed || ')'),
      creci, creci || ' and not (new.creci is null and ' || managed || ')') || personal);
  execute source_sql;
end;
$patch$;
