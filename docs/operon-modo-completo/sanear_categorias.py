#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Saneamento - passo 1: classificar os documentos dos editais ABERTOS sem `categoria`.
Deterministico, custo zero. So preenche `categoria` e `termo_original` (nao toca em tipo,
rotulo, url nem curadoria).

Uso: python3 sanear_categorias.py            # dry-run
     python3 sanear_categorias.py --aplicar
"""
import argparse
import re
import sys
from collections import Counter

sys.path.insert(0, "/home/hermes/operon")
sys.path.insert(0, "/home/hermes/operon/modo_completo")
from gravar_supabase import Supabase  # noqa: E402
from taxonomia import classificar  # noqa: E402


def texto_do_doc(d):
    rot = (d.get("rotulo") or "").strip()
    u = (d.get("url") or "").split("?")[0].rstrip("/").split("/")[-1]
    return rot + " " + re.sub(r"[_\-]+", " ", u)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--aplicar", action="store_true")
    ap.add_argument("--todos", action="store_true")
    a = ap.parse_args()
    sb = Supabase()
    filtro = "" if a.todos else "&situacao=eq.aberto"
    st, eds = sb.chamar("GET", "/rest/v1/oe_edital?select=id,status_curadoria,numero" + filtro)
    eds = eds or []
    print("editais:", len(eds))
    feitos = sem_cat = 0
    cnt = Counter()
    nao_class = []
    for e in eds:
        st, ds = sb.chamar("GET", "/rest/v1/oe_documento?edital_id=eq.%s&select=id,rotulo,url,tipo,categoria" % e["id"])
        for d in (ds or []):
            if (d.get("categoria") or "").strip():
                continue
            cat, termo = classificar(texto_do_doc(d))
            if not cat:
                sem_cat += 1
                nao_class.append((e["numero"], (d.get("rotulo") or "")[:70]))
                continue
            if a.aplicar:
                st2, _ = sb.chamar("PATCH", "/rest/v1/oe_documento?id=eq.%s" % d["id"],
                                   {"categoria": cat, "termo_original": termo})
                if st2 not in (200, 204):
                    print("  falha patch", st2)
                    continue
            feitos += 1
            cnt[cat] += 1
    print("%s: documentos classificados=%d | sem classificacao=%d" % (
        "APLICADO" if a.aplicar else "DRY-RUN", feitos, sem_cat))
    print("categorias:", dict(cnt))
    for x in nao_class[:10]:
        print("  sem:", x)
    return 0


if __name__ == "__main__":
    sys.exit(main())
