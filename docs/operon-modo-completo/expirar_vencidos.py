#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Expiracao automatica: edital com situacao 'aberto' cujo prazo mais recente ja venceu
(mais de 1 dia) vira situacao='encerrado' e ganha evento status_mudou.

Regra: considera o MAIOR prazo_fim das rodadas do edital; so expira se TODOS os
prazos venceram (fluxo continuo com prazo futuro nunca expira).
Nao apaga nada; nao mexe em status_curadoria.

Uso: python3 expirar_vencidos.py            # dry-run
     python3 expirar_vencidos.py --aplicar
"""
import argparse
import datetime
import sys

sys.path.insert(0, "/home/hermes/operon")
from gravar_supabase import Supabase  # noqa: E402


def agora_iso():
    return datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--aplicar", action="store_true")
    a = ap.parse_args()
    sb = Supabase()
    corte = datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(days=1)
    st, eds = sb.chamar("GET", "/rest/v1/oe_edital?situacao=eq.aberto&select=id,numero,titulo,status_curadoria,fonte_id")
    alvos = []
    for e in (eds or []):
        st, rots = sb.chamar("GET", "/rest/v1/oe_rodada?edital_id=eq.%s&select=prazo_fim" % e["id"])
        prazos = []
        for r in (rots or []):
            p = r.get("prazo_fim")
            if p:
                try:
                    prazos.append(datetime.datetime.fromisoformat(p.replace("Z", "+00:00")))
                except Exception:
                    pass
        if prazos and max(prazos) < corte:
            alvos.append((e, max(prazos).date().isoformat()))
    print("abertos:", len(eds or []), "| vencidos (todos os prazos < corte):", len(alvos))
    from collections import Counter
    print("por curadoria:", dict(Counter(e["status_curadoria"] for e, _ in alvos)))
    feitos = 0
    for e, prazo in alvos:
        print("  %-22s | %-12s | prazo %s | %s" % (e["numero"], e["status_curadoria"], prazo, (e["titulo"] or "")[:60]))
        if not a.aplicar:
            continue
        st1, _ = sb.chamar("PATCH", "/rest/v1/oe_edital?id=eq.%s" % e["id"], {"situacao": "encerrado"})
        if st1 not in (200, 204):
            print("   FALHA patch", st1)
            continue
        stc, ev = sb.chamar("GET", "/rest/v1/oe_evento?edital_id=eq.%s&chave_dedup=eq.status:encerrado" % e["id"])
        if not ev:
            sb.chamar("POST", "/rest/v1/oe_evento",
                      {"edital_id": e["id"], "tipo": "status_mudou", "valor_anterior": "aberto",
                       "valor_novo": "encerrado", "ocorrido_em": agora_iso(),
                       "chave_dedup": "status:encerrado", "liberado": False, "origem": "coleta"},
                      prefer="return=minimal")
        feitos += 1
    print("%s: %d edital(is) encerrado(s)" % ("APLICADO" if a.aplicar else "DRY-RUN", feitos))
    return 0


if __name__ == "__main__":
    sys.exit(main())
