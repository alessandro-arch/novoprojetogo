#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""CAPES gravador do Modo Completo (documentos) - linha de base.

Le capes_programas.json + capes_vigentes.json, classifica os documentos reais pela
taxonomia e grava em oe_documento os que ainda nao existem (dedup por url no edital).
Tipo usa o vocabulario existente do check (edital, errata, retificacao, adendo, anexo,
resultado_preliminar, resultado_final, resultado_retificado, resultado_sem_efeito, outro)
e a categoria normalizada fica em `categoria` com o `termo_original` da fonte.

Linha de base: NAO cria eventos (sem notificacao retroativa). Depois da base, o modo
incremental (--incremental) cria evento `novo_documento` equivale a tipo existente.

Uso: python3 capes_gravar.py            # dry-run
     python3 capes_gravar.py --aplicar  # grava
"""
import argparse
import json
import pathlib
import sys
import time

sys.path.insert(0, "/home/hermes/operon")
sys.path.insert(0, "/home/hermes/operon/modo_completo")
from gravar_supabase import Supabase  # noqa: E402
import capes_documentos as CD  # noqa: E402

OP = pathlib.Path("/home/hermes/operon")


def agora():
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())


def tipo_do_categoria(cat, rotulo):
    r = (rotulo or "").lower()
    if cat == "edital_original":
        return "edital"
    if cat == "errata_retificacao_edital":
        return "errata" if "errata" in r else "retificacao"
    if cat == "alteracao_anexo_cronograma":
        if r.strip().startswith("anexo") or " - anexo" in r or "anexo -" in r:
            return "anexo"
        return "adendo"
    if cat == "resultado":
        if "preliminar" in r or "parcial" in r:
            return "resultado_preliminar"
        if "final" in r or "homolog" in r:
            return "resultado_final"
        return "resultado_preliminar"
    if cat == "retificacao_resultado":
        return "resultado_retificado"
    if cat == "suspensao_cancelamento_revogacao":
        if any(k in r for k in ("sem efeito", "anul", "revog", "cancel")):
            return "resultado_sem_efeito"
        return "outro"
    return "outro"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--aplicar", action="store_true")
    ap.add_argument("--limite", type=int, default=0)
    a = ap.parse_args()
    sb = Supabase()
    st, fontes = sb.chamar("GET", "/rest/v1/oe_fonte?select=id,nome")
    capes = [f for f in (fontes or []) if (f.get("nome") or "").upper().startswith("CAPES")]
    if not capes:
        print("fonte CAPES nao encontrada"); return 1
    fid = capes[0]["id"]
    st, eds = sb.chamar("GET", "/rest/v1/oe_edital?fonte_id=eq.%s&select=id,chave_externa&limit=500" % fid)
    por_chave = {e["chave_externa"]: e["id"] for e in (eds or [])}
    ja = set()
    for e in (eds or []):
        st2, ds = sb.chamar("GET", "/rest/v1/oe_documento?edital_id=eq.%s&select=url" % e["id"])
        if st2 == 200 and isinstance(ds, list):
            for d in ds:
                ja.add((e["id"], (d.get("url") or "").strip()))

    programas = json.loads((OP / "capes_programas.json").read_text())
    vigentes = json.loads((OP / "capes_vigentes.json").read_text())
    cands = CD.candidatos(programas, vigentes)
    feitos = pulados_sem_edital = pulados_dup = 0
    from collections import Counter
    tipos = Counter()
    for c in cands:
        alvo = c["edital_numero_rotulo"] or c["edital_pagina"]
        eid = por_chave.get(alvo) or por_chave.get(c["edital_pagina"])
        if not eid:
            pulados_sem_edital += 1
            continue
        if (eid, (c["url"] or "").strip()) in ja:
            pulados_dup += 1
            continue
        tipo = tipo_do_categoria(c["categoria"], c["rotulo"])
        corpo = {
            "edital_id": eid, "tipo": tipo, "rotulo": c["rotulo"], "url": c["url"],
            "formato": "pdf" if (c["url"] or "").lower().split("?")[0].endswith(".pdf") else "doc",
            "versao": 1, "visto_primeira_vez_em": agora(), "substituido": False,
            "categoria": c["categoria"], "termo_original": c["termo_original"],
        }
        tipos[tipo] += 1
        if a.aplicar:
            st2, r2 = sb.chamar("POST", "/rest/v1/oe_documento", corpo, prefer="return=minimal")
            if st2 not in (200, 201, 204):
                print("  falha insert", st2, str(r2)[:150], c["rotulo"][:60])
                continue
        ja.add((eid, (c["url"] or "").strip()))
        feitos += 1
        if a.limite and feitos >= a.limite:
            break
    print("%s: documentos gravados=%d | sem_edital_no_banco=%d | ja_existiam=%d"
          % ("APLICADO" if a.aplicar else "DRY-RUN", feitos, pulados_sem_edital, pulados_dup))
    print("tipos:", dict(tipos))
    return 0


if __name__ == "__main__":
    sys.exit(main())
