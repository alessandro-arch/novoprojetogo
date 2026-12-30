#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Le a caixa innovago.tech@gmail.com por IMAP, tria as respostas recebidas (alertas do
Operon Fomento, duvidas, cancelamentos) e imprime o resumo para o cron entregar no chat.

Estado por UID (nao por UNSEEN): guarda o maior UID visto em estado_caixa_operon.json.
- primeira execucao: linha de base (guarda o maior UID, sem avisar);
- depois: avisa so as mensagens com UID maior que o guardado (max 50 por rodada);
- nao altera a caixa: nao marca lida, nao apaga, nao move.

Uso: python3 ler_caixa_operon.py            # mostra sem gravar
     python3 ler_caixa_operon.py --aplicar  # grava o estado (o cron usa assim)
"""
import argparse
import email
import email.header
import imaplib
import json
import os
import pathlib
import re
import sys
from email.utils import parseaddr

ESTADO = pathlib.Path("/home/hermes/operon/estado_caixa_operon.json")
ENV = pathlib.Path.home() / ".hermes" / ".env"


def cfg(nome, padrao=None):
    v = os.environ.get(nome)
    if v:
        return v
    try:
        txt = ENV.read_text(encoding="utf-8", errors="ignore")
    except OSError:
        return padrao
    m = re.search(rf"(?im)^(?:export\s+)?{nome}\s*=\s*['\"]?([^\n'\"]+)", txt)
    return m.group(1).strip() if m else padrao


def dec(v):
    if not v:
        return ""
    try:
        return str(email.header.make_header(email.header.decode_header(v)))
    except Exception:
        return str(v)


def corpo(msg):
    texto = ""
    if msg.is_multipart():
        for part in msg.walk():
            if part.get_content_type() == "text/plain" and "attachment" not in (part.get("Content-Disposition") or ""):
                try:
                    texto += part.get_payload(decode=True).decode(part.get_content_charset() or "utf-8", "replace")
                except Exception:
                    pass
        if not texto:
            for part in msg.walk():
                if part.get_content_type() == "text/html":
                    try:
                        texto = part.get_payload(decode=True).decode(part.get_content_charset() or "utf-8", "replace")
                    except Exception:
                        pass
                    break
    else:
        try:
            texto = msg.get_payload(decode=True).decode(msg.get_content_charset() or "utf-8", "replace")
        except Exception:
            texto = ""
    if "<" in texto and ">" in texto:
        texto = re.sub(r"<[^>]+>", " ", texto)
    return re.sub(r"\s+", " ", texto).strip()


def classifica(texto: str, assunto: str) -> str:
    t = (texto + " " + assunto).lower()
    if re.search(r"cancelar|descadastr|parar de receber|nao quero (mais )?receber|não quero", t):
        return "CANCELAMENTO"
    if re.search(r"duvida|dúvida|pergunta|informacao|informação|como faço|como faco|poderia|gostaria de saber", t) or "?" in t:
        return "DUVIDA"
    return "RESPOSTA"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--aplicar", action="store_true")
    a = ap.parse_args()
    addr, pw = cfg("EMAIL_ADDRESS"), cfg("EMAIL_PASSWORD")
    if not addr or not pw:
        print("SEM_CREDENCIAIS_GMAIL")
        return 2
    imap = imaplib.IMAP4_SSL("imap.gmail.com", 993, timeout=30)
    imap.login(addr, pw)
    imap.select("INBOX", readonly=True)
    # Foco: so mensagens ligadas ao Operon Fomento (replies trazem a frase no corpo citado)
    achados = set()
    for q in ('"Operon Fomento"', "Operon Fomento"):
        try:
            typ, d = imap.uid("search", None, "X-GM-RAW", q)
            achados |= {int(x) for x in (d[0].split() if d and d[0] else [])}
        except Exception:
            pass
    uids = sorted(achados)
    maior = max(uids) if uids else 0

    estado = {"ultimo_uid": 0}
    existe = ESTADO.exists()
    if existe:
        try:
            estado = json.loads(ESTADO.read_text())
        except Exception:
            estado = {"ultimo_uid": 0}
    ultimo = int(estado.get("ultimo_uid") or 0)

    if not existe:
        if a.aplicar:
            ESTADO.write_text(json.dumps({"ultimo_uid": maior}))
        print("LINHA DE BASE: ultimo UID %d registrado, sem aviso" % maior)
        imap.logout()
        return 0

    novos = sorted(u for u in uids if u > ultimo)[-20:]
    if not novos:
        imap.logout()
        return 0

    linhas = []
    for u in novos:
        typ, raw = imap.uid("fetch", str(u), "(RFC822)")
        if typ != "OK" or not raw or not raw[0]:
            continue
        try:
            msg = email.message_from_bytes(raw[0][1])
        except Exception:
            continue
        assunto = dec(msg.get("Subject"))
        nome, frm = parseaddr(dec(msg.get("From")))
        texto = corpo(msg)
        linhas.append("[%s] %s <%s>\n  %s" % (classifica(texto, assunto), assunto or "(sem assunto)",
                                             frm or nome, (texto or "(vazio)")[:220]))
    imap.logout()
    if a.aplicar:
        ESTADO.write_text(json.dumps({"ultimo_uid": max(novos)}))
    if not linhas:
        return 0
    print("OPERON FOMENTO · caixa innovago.tech@gmail.com · %d mensagem(ns) nova(s)" % len(linhas))
    for x in linhas:
        print("\n" + x)
    return 0


if __name__ == "__main__":
    sys.exit(main())
