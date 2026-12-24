#!/usr/bin/env python3
"""Gera 05_dados_reais.sql a partir da cópia das propostas reais da Finep usada nos testes do
portal (src/test/fixtures/finep-estruturada.json, lida de oe_extracao em 24/12/2026, só leitura).
As 22 propostas de elegibilidade e as 14 contrapartidas estruturadas são cópias exatas (mesmos
ids, textos e datas). Os 57 registros legados de contrapartida são SINTÉTICOS, com a mesma
distribuição de status da produção (49 pendente, 4 aprovado, 4 editado)."""
import json, pathlib
aqui = pathlib.Path(__file__).resolve().parent
dados = json.loads((aqui.parents[2] / "src/test/fixtures/finep-estruturada.json").read_text())
q = lambda v: "null" if v is None else "'" + str(v).replace("'", "''") + "'"
FONTE = "31c88e74-e5b0-450d-9abe-bf84f9dbabe6"  # id real da fonte Finep; entra na impressão digital
out = ["-- GERADO por gerar_dados_reais.py. Não editar à mão.",
       f"insert into public.oe_fonte (id, slug, nome, url_base, esfera) values ('{FONTE}','finep','Finep','https://www.finep.gov.br','nacional');"]
editais, docs = {}, {}
for l in dados:
    e = l["oe_edital"]; editais[e["id"]] = e
    for d in e.get("oe_documento") or []: docs[d["id"]] = d
for e in editais.values():
    out.append("insert into public.oe_edital (id, fonte_id, numero, ano, titulo, chave_externa, url_oficial, status_curadoria) values "
               f"({q(e['id'])},'{FONTE}',{q(e['numero'])},{e['ano']},{q(e['titulo'])},{q(e['numero'])},{q(e['url_oficial'])},{q(e['status_curadoria'])});")
for d in docs.values():
    out.append("insert into public.oe_documento (id, edital_id, tipo, rotulo, url, formato, hash_sha256, versao, publicado_em, visto_primeira_vez_em, substituido) values "
               f"({q(d['id'])},{q(d['edital_id'])},{q(d['tipo'])},{q(d['rotulo'])},{q(d['url'])},{q(d['formato'])},{q(d.get('hash_sha256'))},{d['versao']},{q(d.get('publicado_em'))},{q(d['visto_primeira_vez_em'])},{str(bool(d.get('substituido'))).lower()});")
for l in dados:
    out.append("insert into public.oe_extracao (id, edital_id, fonte_id, url_origem, campo, valor, trecho_origem, documento_id, pagina, confianca, status, created_at) values "
               f"({q(l['id'])},{q(l['edital_id'])},'{FONTE}',{q(l['url_origem'])},{q(l['campo'])},{q(l['valor'])},{q(l['trecho_origem'])},{q(l['documento_id'])},{q(l['pagina'])},{q(l['confianca'])},{q(l['status'])},{q(l['created_at'])});")
out.append("""
-- 57 registros LEGADOS de contrapartida (texto simples). Sintéticos, com a distribuição real.
insert into public.oe_edital (id, fonte_id, numero, ano, titulo, chave_externa, url_oficial)
select ('00000000-0000-0000-0001-' || lpad(g::text, 12, '0'))::uuid, '00000000-0000-0000-0000-0000000000f1',
       'LEG-' || g, 2026, 'Edital legado ' || g, 'leg-' || g, 'https://exemplo.test/leg-' || g
  from generate_series(1, 50) g;
insert into public.oe_extracao (edital_id, campo, valor, trecho_origem, confianca, status, revisado_por, revisado_em)
select ('00000000-0000-0000-0001-' || lpad(e::text, 12, '0'))::uuid, 'contrapartida',
       'Contrapartida minima de ' || (5 + e) || '% do valor solicitado', 'contrapartida minima', 'media', st,
       case when st <> 'pendente' then '00000000-0000-0000-0000-00000000c001'::uuid end,
       case when st <> 'pendente' then timestamptz '2026-12-08 11:05:33+00' end
  from (select g as e, 'pendente' as st from generate_series(1, 47) g
        union all select g, 'pendente' from generate_series(1, 2) g
        union all select g, 'aprovado' from generate_series(47, 50) g
        union all select g, 'editado'  from generate_series(43, 46) g) x;
""")
(aqui / "05_dados_reais.sql").write_text("\n".join(out) + "\n")
print(len(editais), "editais,", len(docs), "documentos,", len(dados), "propostas reais")
