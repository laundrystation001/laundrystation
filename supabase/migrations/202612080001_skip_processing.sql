-- Keep historical Processing orders eligible to move to Ready.
do $$
declare
  definition text := pg_get_functiondef('public.laundry_write(text, uuid, jsonb)'::regprocedure);
  updated_definition text;
begin
  updated_definition := replace(definition, 'when ''Received'' then ''Processing''', 'when ''Received'' then ''Ready''');
  if updated_definition = definition then
    raise exception 'Expected Received transition missing from laundry_write';
  end if;
  execute updated_definition;
end;
$$;
