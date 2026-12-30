#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""CAPES - Modo Completo: documentos (resultados, retificacoes, comunicados...) das paginas
de programa ja lidas por capes_programas.py.

Nao escreve no banco. Le capes_programas.json + capes_vigentes.json, devolve os candidatos
para documento/evento e aplica as regras de deduplicacao do Modo Completo.

Uso:
  python3 capes_documentos.py             # mostra o resumo (nao grava)
  python3 capes_documentos.py --estado /tmp/capes_estado.json --simular   # roda 2x e prova a dedup
"""
import argparse
import hashlib
import json
import pathlib
import re
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from taxonomia import classificar  # noqa: E402

OP = pathlib.Path("/home/hermes/operon")
EXT_DOC = (".pdf", ".doc", ".docx", ".odt", ".xls", ".xlsx", ".rtf", ".zip")

RE_NUM = re.compile(r"(?:edital|chamada)?[^\d]{0,20}n[ºo°]?\s*(\d{1,3})\s*/\s*(\d{4})", re.I)
RE_NUM_2 = re.compile(r"(?:edital|chamada)[^\d]{0,20}(\d{1,3})(?:\s*/\s*(\d{4}))?", re.I)


def eh_documento(doc: dict) -> bool:
    """Documento de verdade, nao link de formulario/site: arquivo pdf/doc ou rotulo 'formato - pdf'."""
    u = (doc.get("url") or "").lower().split("?")[0]
    rot = doc.get("rotulo") or ""
    if u.endswith(EXT_DOC):
        return True
    return bool(re.search(r"formato\s*-?\s*pdf", rot, re.I))


def numero_do_rotulo(texto: str):
    """(num, ano) quando o rotulo cita numero de edital; senao None."""
    m = RE_NUM.search(texto or "")
    if m:
        return int(m.group(1)), (int(m.group(2)) if m.group(2) else None)
    m = RE_NUM_2.search(texto or "")
    if m:
        return int(m.group(1)), (int(m.group(2)) if m.group(2) else None)
    return None


def sha_url(url: str) -> str:
    return hashlib.sha256((url or "").strip().lower().encode()).hexdigest()


def candidatos(programas: list, vigentes: list) -> list:
    """Documentos reais das paginas de programa + categoria + vinculo com o edital do programa."""
    vig = {v.get("programa"): v for v in (vigentes or [])}
    out = []
    for pg in (programas or []):
        prog = pg.get("titulo") or ""
        vv = vig.get(prog) or {}
        edital_pag = vv.get("edital_pagina") or ""       # "11/2026"
        for doc in (pg.get("docs") or []):
            if not eh_documento(doc):
                continue
            rot = (doc.get("rotulo") or "").strip()
            cat, termo = classificar(rot)
            if not cat:
                bibliografico = True   # modelo/anexo de formulario/termo de outorga, nao documento de edital
                continue
            n = numero_do_rotulo(rot)
            edital_num = None
            vinculo = "programa"
            if n:
                edital_num = "%02d/%s" % (n[0], n[1]) if n[1] else None
                if edital_pag and (n[0] == int(edital_pag.split("/")[0])):
                    vinculo = "edital_do_programa"
                else:
                    vinculo = "outro_edital"
            out.append({
                "programa": prog,
                "edital_pagina": edital_pag or None,
                "edital_numero_rotulo": edital_num,
                "vinculo": vinculo,
                "categoria": cat,
                "termo_original": termo,
                "rotulo": rot,
                "url": doc.get("url"),
                "hash_url": sha_url(doc.get("url")),
                "documento": "formato - pdf" in rot.lower() or rot[-4:].lower() in (".pdf",),
            })
    return out


def eventos_novos(cands: list, estado: dict) -> list:
    """1 evento por documento novo; repete url, repete rotulo no mesmo programa ou arquivo
    identico (hash_url) nao gera evento."""
    vistos_url = set(estado.get("urls") or [])
    vistos_rot = set(estado.get("rotulos") or [])
    novos = []
    for c in cands:
        chave_rot = "%s|%s" % (c["programa"].lower(), re.sub(r"\s+", " ", c["rotulo"]).strip().lower())
        if c["hash_url"] in vistos_url or chave_rot in vistos_rot:
            continue
        vistos_url.add(c["hash_url"])
        vistos_rot.add(chave_rot)
        novos.append(c)
    return novos


def marcar(cands: list, estado: dict) -> dict:
    estado["urls"] = list(set(estado.get("urls") or []) | {c["hash_url"] for c in cands})
    estado["rotulos"] = list(set(estado.get("rotulos") or [])
                            | {"%s|%s" % (c["programa"].lower(), re.sub(r"\s+", " ", c["rotulo"]).strip().lower())
                               for c in cands})
    return estado


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--estado", default="/tmp/capes_documentos_estado.json")
    ap.add_argument("--simular", action="store_true", help="roda duas vezes e mostra a deduplicacao")
    a = ap.parse_args()
    programas = json.loads((OP / "capes_programas.json").read_text())
    vigentes = json.loads((OP / "capes_vigentes.json").read_text())
    cands = candidatos(programas, vigentes)
    from collections import Counter
    cnt = Counter(c["categoria"] for c in cands)
    print("documentos reais (pdf/doc):", len(cands))
    for k, v in cnt.most_common():
        print("  %-32s %d" % (k, v))
    print("vinculo:", dict(Counter(c["vinculo"] for c in cands)))
    est = json.loads(pathlib.Path(a.estado).read_text()) if pathlib.Path(a.estado).exists() else {}
    novos = eventos_novos(cands, est)
    print("1a rodada: eventos novos =", len(novos))
    if a.simular:
        est = marcar(cands, est)
        novos2 = eventos_novos(cands, est)
        print("2a rodada (depois de marcar): eventos novos =", len(novos2))
        pathlib.Path(a.estado).write_text(json.dumps(est))


if __name__ == "__main__":
    main()
