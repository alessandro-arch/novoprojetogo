#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Coleta da CHAMADA HORIZON EUROPE (FAPES) - preparada, em DRY-RUN.

Le a pagina https://fapes.es.gov.br/chamadas-internacionais (bloco de arquivos com
data-titulo/data-descricao/data-nome-arquivo/data-data), classifica os documentos e
mostra o que seria gravado no edital ja existente (chave_externa chamada-horizon-europe-2027):
tipos corrigidos, data de publicacao e a rodada em fluxo continuo.

Uso: python3 coleta_horizon.py            # dry-run (nao grava)
     python3 coleta_horizon.py --aplicar
"""
import argparse
import html as _html
import json
import re
import sys
import time
import urllib.request

sys.path.insert(0, "/home/hermes/operon")
from gravar_supabase import Supabase  # noqa: E402

URL = "https://fapes.es.gov.br/chamadas-internacionais"
CHAVE = "chamada-horizon-europe-2027"
UA = {"User-Agent": "OperonEditais/1.0 (alessandro@icca.org.br)"}


def data_iso(ddmmyyyy):
    try:
        d, m, a = ddmmyyyy.split("/")
        return "%s-%s-%s" % (a, m, d)
    except Exception:
        return None


def ler_pagina():
    h = urllib.request.urlopen(urllib.request.Request(URL, headers=UA), timeout=60).read().decode("utf-8", "replace")
    itens = []
    for blk in re.findall(r'<tr class="linha-arquivo-item"(.*?)</tr>', h, re.S):
        def attr(nome):
            m = re.search(r'data-%s="([^"]*)"' % nome, blk)
            return _html.unescape(m.group(1)) if m else ""
        href = re.search(r'href="([^"]+?\.pdf[^"]*)"', blk)
        itens.append({"titulo": attr("titulo"), "descricao": attr("descricao"),
                      "arquivo": attr("nome-arquivo"), "data": data_iso(attr("data")),
                      "url": (_html.unescape(href.group(1)) if href else None)})
    return itens


def tipo_do_item(t):
    u = t.upper()
    if "ALTERA" in u or "RETIFICA" in u or "ERRATA" in u:
        return "retificacao"
    if "DIRETRIZES" in u or "EDITAL" in u or "CHAMADA" in u:
        return "edital"
    return "anexo"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--aplicar", action="store_true")
    a = ap.parse_args()
    itens = ler_pagina()
    print("itens na pagina:", len(itens))
    for i in itens:
        print(" -", i["titulo"][:60], "|", i["data"], "|", tipo_do_item(i["titulo"]), "|", i["arquivo"])
    sb = Supabase()
    st, eds = sb.chamar("GET", "/rest/v1/oe_edital?chave_externa=eq.%s&select=id,numero,titulo,publicado_em,url_oficial" % CHAVE)
    if not eds:
        print("edital nao encontrado por chave_externa=%s" % CHAVE)
        return 1
    ed = eds[0]
    print("\nedital existente:", ed)
    st, docs = sb.chamar("GET", "/rest/v1/oe_documento?edital_id=eq.%s&select=id,tipo,rotulo,url" % ed["id"])
    from urllib.parse import unquote
    por_arquivo = {}
    for d in (docs or []):
        u = unquote(d.get("url") or "").split("?")[0].lower()
        por_arquivo[u.rsplit("/", 1)[-1]] = d
    plano = []
    for i in itens:
        arq = unquote(i["arquivo"] or "").lower()
        d = por_arquivo.get(arq)
        if not d:
            u = unquote(i["url"] or "").split("?")[0].lower()
            d = por_arquivo.get(u.rsplit("/", 1)[-1])
        plano.append({"item": i, "tipo_novo": tipo_do_item(i["titulo"]), "doc_id": d["id"] if d else None,
                      "tipo_atual": d["tipo"] if d else None})
    for p in plano:
        i = p["item"]
        print("  %s | atual=%s -> novo=%s | %s" % ("OK " if p["tipo_atual"] == p["tipo_novo"] else "MUD", p["tipo_atual"], p["tipo_novo"], i["titulo"][:50]))
    faltando = [p for p in plano if not p["doc_id"]]
    print("documentos faltando no banco:", len(faltando))
    # rodada em fluxo continuo (texto da home da FAPES: 'CHAMADA HORIZON EUROPE - Inscricoes ate 31/12/2027')
    st, rots = sb.chamar("GET", "/rest/v1/oe_rodada?edital_id=eq.%s&select=id,prazo_fim,texto_original" % ed["id"])
    print("rodadas atuais:", rots)
    if a.aplicar:
        for p in plano:
            if not p["doc_id"]:
                continue
            i = p["item"]
            corpo = {"tipo": p["tipo_novo"], "rotulo": i["descricao"] or i["titulo"], "publicado_em": i["data"]}
            st2, r2 = sb.chamar("PATCH", "/rest/v1/oe_documento?id=eq.%s" % p["doc_id"], corpo)
            print("patch doc", p["doc_id"], st2)
        if not rots:
            st3, r3 = sb.chamar("POST", "/rest/v1/oe_rodada",
                                {"edital_id": ed["id"], "ordem": 1, "abertura": None, "prazo_fim": "2027-12-31",
                                 "observacao": "Fluxo contínuo; inscrições até 31/12/2027 (quadro de avisos da FAPES)",
                                 "texto_original": "CHAMADA HORIZON EUROPE - Inscrições até 31/12/2027"},
                                prefer="return=minimal")
            print("rodada", st3, r3)
        if not ed.get("publicado_em"):
            print("set publicado_em 2025-09-16:", sb.chamar("PATCH", "/rest/v1/oe_edital?id=eq.%s" % ed["id"],
                                                            {"publicado_em": "2025-09-16"})[0])

    return 0


if __name__ == "__main__":
    sys.exit(main())
