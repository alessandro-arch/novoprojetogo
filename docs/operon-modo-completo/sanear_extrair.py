#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Saneamento - passo 2: extracao DeepSeek (trecho verificado) para campos vazios dos
editais ABERTOS e uteis (status_curadoria em publicado/rascunho/em_revisao).

Para cada campo vazio (objetivo, quem_pode, contrapartida, resumo_tldr) sem extracao
preenchida, le o PDF do edital principal, pede o JSON ao DeepSeek com reasoning none,
confere o trecho_origem por substring no texto e grava em oe_extracao (status pendente,
confianca alta). Nunca sobrescreve valor ja existente.

Uso: python3 sanear_extrair.py            # dry-run
     python3 sanear_extrair.py --aplicar
"""
import argparse
import json
import pathlib
import re
import subprocess
import sys
import time
import urllib.request

sys.path.insert(0, "/home/hermes/operon")
from gravar_supabase import Supabase  # noqa: E402

KEY = open("/home/hermes/.hermes/secrets/openrouter_openhands.key").read().strip()
MODELO = "deepseek/deepseek-v4.1-flash-1214"
CAMPOS = ("objetivo", "quem_pode", "contrapartida", "resumo_tldr")
CACHE = pathlib.Path("/home/hermes/operon/tmp/sanear_extrair")
CACHE.mkdir(parents=True, exist_ok=True)
PROMPT = """Voce e um extrator de dados de editais de fomento. Leia o texto e devolva SOMENTE JSON valido:
{"objetivo": {"valor": "...", "trecho_origem": "..."}, "quem_pode": {"valor": "...", "trecho_origem": "..."}, "contrapartida": {"valor": "...", "trecho_origem": "..."}, "resumo_tldr": {"valor": "...", "trecho_origem": "..."}}
Regras: trecho_origem copia LITERAL de ate 200 chars do texto; se o campo nao aparecer, valor null; nunca invente; objetivo 1-2 frases; quem_pode publico elegivel; contrapartida exigencia se houver; resumo_tldr 1 frase.
TEXTO:
"""


def norm(s):
    return re.sub(r"\s+", " ", s or "").strip().lower()


def baixar(url, dst):
    if dst.exists() and dst.stat().st_size > 1000:
        return True
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "OperonEditais/1.0 (alessandro@icca.org.br)"})
        dst.write_bytes(urllib.request.urlopen(req, timeout=120).read())
        return True
    except Exception as e:
        print("  download falhou", str(e)[:100])
        return False


def texto_pdf(pdf):
    txt = pdf.with_suffix(".txt")
    if not txt.exists():
        subprocess.run(["pdftotext", "-layout", str(pdf), str(txt)], check=True, timeout=120)
    return txt.read_text(errors="replace")


def extrair(txt):
    corpo = {"model": MODELO, "messages": [{"role": "user", "content": PROMPT + txt[:18000]}],
             "max_tokens": 2000, "temperature": 0, "reasoning": {"effort": "none"}}
    req = urllib.request.Request("https://openrouter.ai/api/v1/chat/completions",
                                 data=json.dumps(corpo).encode(),
                                 headers={"Authorization": "Bearer " + KEY, "Content-Type": "application/json"})
    r = json.loads(urllib.request.urlopen(req, timeout=180).read())
    cont = r["choices"][0]["message"].get("content") or ""
    m = re.search(r"\{.*\}", cont, re.S)
    js = json.loads(m.group(0)) if m else {}
    return js, float((r.get("usage") or {}).get("cost") or 0)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--aplicar", action="store_true")
    ap.add_argument("--limite", type=int, default=0)
    ap.add_argument("--todos", action="store_true")
    a = ap.parse_args()
    sb = Supabase()
    filtro = "" if a.todos else "&situacao=eq.aberto&status_curadoria=in.(publicado,rascunho,em_revisao)"
    st, eds = sb.chamar("GET", "/rest/v1/oe_edital?select=id,numero,fonte_id,titulo,status_curadoria,objetivo,quem_pode,contrapartida,resumo_tldr" + filtro)
    eds = eds or []
    alvos = 0
    total_usd = 0.0
    gravados = 0
    for e in eds:
        st, exs = sb.chamar("GET", "/rest/v1/oe_extracao?edital_id=eq.%s&select=campo,valor,status" % e["id"])
        tem = {(x.get("campo")) for x in (exs or []) if (x.get("valor") or "").strip()}
        faltam = [c for c in CAMPOS if not (e.get(c) or "").strip() and c not in tem]
        if not faltam:
            continue
        st, docs = sb.chamar("GET", "/rest/v1/oe_documento?edital_id=eq.%s&select=id,url,tipo" % e["id"])
        pdf_url = None
        doc_id = None
        for pref in ("edital", None):
            for d in (docs or []):
                u = (d.get("url") or "")
                if pref and d.get("tipo") != pref:
                    continue
                if u.lower().split("?")[0].endswith(".pdf"):
                    pdf_url, doc_id = u, d["id"]
                    break
            if pdf_url:
                break
        if not pdf_url:
            print("  sem PDF:", e["numero"], e.get("titulo", "")[:50])
            continue
        alvos += 1
        print("\n==", e["numero"], "|", (e.get("titulo") or "")[:60], "| faltam:", faltam)
        pdf = CACHE / ("%s.pdf" % e["id"])
        if not baixar(pdf_url, pdf):
            continue
        try:
            txt = texto_pdf(pdf)
        except Exception as ex:
            print("  pdftotext falhou", str(ex)[:80]); continue
        if len(txt) < 500:
            print("  texto curto"); continue
        try:
            js, custo = extrair(txt)
        except Exception as ex:
            print("  DeepSeek falhou", str(ex)[:120]); continue
        total_usd += custo
        for campo in faltam:
            d = js.get(campo) or {}
            valor = (d.get("valor") or "").strip() if isinstance(d.get("valor"), str) else ""
            trecho = (d.get("trecho_origem") or "").strip() if isinstance(d.get("trecho_origem"), str) else ""
            ok = bool(valor) and bool(trecho) and norm(trecho) in norm(txt)
            print("  %-14s %s" % (campo, "VERIFICADO" if ok else "nao encontrado"))
            if ok and a.aplicar:
                st2, r2 = sb.chamar("POST", "/rest/v1/oe_extracao",
                                    {"edital_id": e["id"], "fonte_id": e["fonte_id"], "campo": campo,
                                     "valor": valor, "trecho_origem": trecho[:200], "documento_id": doc_id,
                                     "url_origem": pdf_url, "status": "pendente", "confianca": "alta"},
                                    prefer="return=minimal")
                if st2 in (200, 201, 204):
                    gravados += 1
                else:
                    print("   gravacao falhou", st2, str(r2)[:100])
        if a.limite and alvos >= a.limite:
            break
    print("\n%s: editais=%d campos gravados=%d | DeepSeek US$ %.6f" % (
        "APLICADO" if a.aplicar else "DRY-RUN", alvos, gravados, total_usd))
    return 0


if __name__ == "__main__":
    sys.exit(main())
