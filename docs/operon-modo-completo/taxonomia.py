#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""PROTOTIPO (isolado, nao altera producao): taxonomia unica de documentos das 4 agencias.

Mapeia rotulo/arquivo de documento para as 12 categorias do Modo Completo, guardando
sempre o TERMO ORIGINAL da fonte.
"""

CATEGORIAS = [
    "suspensao_cancelamento_revogacao",
    "retificacao_resultado",
    "resultado_recursos",
    "resultado",
    "lista_inscritos_habilitados",
    "convocacao_suplentes",
    "prorrogacao_recurso",
    "prorrogacao_inscricao",
    "alteracao_anexo_cronograma",
    "errata_retificacao_edital",
    "comunicado_aviso",
    "edital_original",
]

# ordem: mais especifico primeiro (o primeiro match vence)
REGRAS = [
    ("suspensao_cancelamento_revogacao",
     ["suspensao", "suspenso", "cancelamento", "cancelado", "anulacao", "anulado",
      "revogacao", "revogado", "sem efeito", "restabelec", "tornado sem efeito"]),
    ("retificacao_resultado",
     ["retificacao do resultado", "retificacao de resultado", "errata do resultado",
      "republicacao de resultado", "republicacao do resultado", "resultado retificado",
      "resultado republicado"]),
    ("resultado_recursos",
     ["resultado de recurso", "resultado dos recursos", "resultado do recurso",
      "resultado da analise de recurso", "julgamento de recurso", "julgamento dos recursos",
      "resultado recursal", "deferimento de recurso", "indeferimento de recurso"]),
    ("resultado",
     ["resultado final homologado", "resultado homologado", "homologacao do resultado",
      "resultado final", "resultado preliminar", "resultado parcial", "resultado",
      "homologado", "homologacao"]),
    ("lista_inscritos_habilitados",
     ["lista de inscritos", "inscritos", "habilitados", "inabilitados", "habilitacao",
      "resultado da habilitacao", "lista de habilitados"]),
    ("convocacao_suplentes",
     ["suplente", "convocacao", "remanejamento", "nova chamada", "cadastro de reserva",
      "classificacao final", "classificados"]),
    ("prorrogacao_recurso",
     ["prazo de recurso", "prazo recursal", "recurso", "prorrogacao do prazo de recurso",
      "reabertura do prazo de recurso"]),
    ("prorrogacao_inscricao",
     ["prorrogacao de prazo", "prorrogacao", "reabertura de prazo", "reabertura de inscricoes",
      "prazo de inscricao", "inscricoes prorrogadas", "prorrogado"]),
    ("alteracao_anexo_cronograma",
     ["anexo", "cronograma", "adendo", "aditivo", "termo aditivo", "alteracao"]),
    ("errata_retificacao_edital",
     ["errata", "retificacao", "retificado", "retifcacao", "retifica"]),
    ("comunicado_aviso",
     ["comunicado", "aviso", "informe", "nota oficial"]),
    ("edital_original",
     ["edital", "chamada", "chamamento", "regulamento", "selecao"]),
]


def _norm(s):
    import unicodedata
    s = unicodedata.normalize("NFKD", s or "")
    s = "".join(c for c in s if not unicodedata.combining(c))
    return " ".join(s.lower().split())


def classificar(*textos):
    """Devolve (categoria, termo_original) ou (None, None)."""
    bruto = " ".join(t for t in textos if t)
    n = _norm(bruto)
    for cat, termos in REGRAS:
        for t in termos:
            if _norm(t) in n:
                return cat, t
    return None, None


if __name__ == "__main__":
    import json
    import pathlib
    import sys

    arquivos = [
        ("CAPES", "/home/hermes/operon/capes_programas.json", "capes"),
        ("FAPES", "/tmp/cf_completo.json", "edital"),
        ("CNPq", "/tmp/cc_completo.json", "edital"),
        ("FINEP", "/tmp/coleta_finep.json", "edital"),
    ]
    for nome, arq, modo in arquivos:
        p = pathlib.Path(arq)
        if not p.exists():
            print(nome, "arquivo ausente", arq)
            continue
        txt = p.read_text()
        i = txt.find("{\n")
        d = json.loads(txt[i:]) if i >= 0 and modo != "capes" else json.loads(txt)
        if modo == "capes":
            docs = []
            for pg in d:
                for doc in (pg.get("docs") or []):
                    docs.append(doc.get("rotulo") or "")
        else:
            docs = []
            for e in d.get("editais", []):
                for doc in (e.get("documentos") or []):
                    texto = " ".join(str(v) for k, v in doc.items() if k != "url" and v)
                    docs.append(texto)
        from collections import Counter
        c = Counter()
        sem = 0
        for t in docs:
            cat, _ = classificar(t)
            if cat:
                c[cat] += 1
            else:
                sem += 1
        print("%s: documentos=%d | classificados=%d | sem_categoria=%d" % (nome, len(docs), sum(c.values()), sem))
        for cat in CATEGORIAS:
            if c.get(cat):
                print("   %-32s %d" % (cat, c[cat]))
