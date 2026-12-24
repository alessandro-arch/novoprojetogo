-- Arnês de teste. Cada caso roda numa subtransação; por padrão o efeito é desfeito.
create schema if not exists t;
grant usage on schema t to public;
create table if not exists t.resultado (n serial primary key, nome text, passou boolean, detalhe text);
grant all on t.resultado to public; grant all on sequence t.resultado_n_seq to public;

create or replace function t.exige(_cond boolean, _msg text default 'condicao falsa') returns void language plpgsql as $$
begin if _cond is not true then raise exception 'EXIGE: %', _msg; end if; end $$;

-- _papel: postgres | authenticated | anon | service_role | operon_coletor ; _sub: usuário do JWT
create or replace function t.caso(_nome text, _espera text, _papel text, _sub uuid, _sql text, _mantem boolean default false)
returns void language plpgsql as $$
declare v_ok boolean; v_det text := ''; v_state text;
begin
  begin
    perform set_config('request.jwt.claims', case when _sub is null then json_build_object('role',_papel)::text
                                                  else json_build_object('role',_papel,'sub',_sub)::text end, true);
    if _papel <> 'postgres' then execute format('set local role %I', _papel); end if;
    execute _sql;
    set constraints all immediate;   -- dispara as validações DEFERRED dentro do caso
    set constraints all deferred;
    reset role;
    perform set_config('request.jwt.claims', '', true);
    if not _mantem then raise exception 'DESFAZ_OK'; end if;
    v_ok := (_espera = 'ok');
    if not v_ok then v_det := 'esperava erro e nao houve'; end if;
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate;
    if sqlerrm = 'DESFAZ_OK' then
      v_ok := (_espera = 'ok'); if not v_ok then v_det := 'esperava erro e nao houve'; end if;
    else
      v_ok := (_espera <> 'ok') and (_espera = 'erro' or _espera = v_state);
      v_det := v_state || ' ' || sqlerrm;
    end if;
  end;
  insert into t.resultado (nome, passou, detalhe) values (_nome, v_ok, v_det);
end $$;
