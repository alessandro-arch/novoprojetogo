"""HTTP real com JWTs sintéticos, restrito a 127.0.0.1 e PostgreSQL descartável."""
import base64, hashlib, hmac, json, pathlib, sys, time, urllib.request, urllib.error
port, folder = sys.argv[1:]
url = f'http://127.0.0.1:{port}'
secret = b'somente-teste-isolado-sem-valor-em-producao-2026'
def token(role, uid=None):
    enc = lambda x: base64.urlsafe_b64encode(json.dumps(x).encode()).rstrip(b'=')
    payload = dict(role=role, exp=int(time.time())+300)
    if uid: payload['sub'] = uid
    s = enc({'alg':'HS256','typ':'JWT'})+b'.'+enc(payload)
    return (s+b'.'+base64.urlsafe_b64encode(hmac.new(secret,s,hashlib.sha256).digest()).rstrip(b'=')).decode()
cur = token('authenticated','00000000-0000-0000-0000-00000000c001')
common = token('authenticated','00000000-0000-0000-0000-00000000a001')
collector = token('service_role')
def request(method, path, auth=None, data=None):
    headers = {'Content-Type':'application/json','Prefer':'return=representation'}
    if auth: headers['Authorization'] = 'Bearer '+auth
    req=urllib.request.Request(url+path,data=None if data is None else json.dumps(data).encode(),headers=headers,method=method)
    try:
        with urllib.request.urlopen(req, timeout=10) as response:
            b=response.read(); return response.status, json.loads(b) if b else None
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read())
# Espera somente a API responder, com limite e inspeção do log em caso de falha.
for _ in range(100):
    try:
        status,_=request('GET','/')
        if status==200: break
    except (ConnectionError,urllib.error.URLError):
        time.sleep(.1)
else: raise RuntimeError('PostgREST isolado nao respondeu; conferir postgrest.log')
checks=[]
def check(name, condition, evidence):
    if not condition: raise AssertionError(f'{name}: {evidence}')
    checks.append(name); print('ok    | API '+name)
x='00000000-0000-0000-0000-00000000aa01'
s,b=request('POST','/oe_extracao',cur,dict(id=x,edital_id='00000000-0000-0000-0000-0000000000e4',campo='elegibilidade_participante',confianca='alta',url_origem='https://exemplo.test/e4.pdf',valor=json.dumps(dict(tipo_participante='empresa',papel='proponente',natureza='privada_com_fins_lucrativos',estado='permitido',forma='direta',evidencia='Empresas podem propor'))))
check('01 curadora cria proposta pendente',s==201,b)
for auth,who in [(cur,'curadora'),(collector,'coletor')]:
    s,b=request('PATCH',f'/oe_extracao?id=eq.{x}',auth,dict(status='aprovado',revisado_por='00000000-0000-0000-0000-00000000c001',revisado_em='2026-12-24T23:00:00Z'))
    check('02 '+who+' nao aprova por PATCH direto',s==403 and b['code']=='42501',b)
s,b=request('POST','/rpc/oe_eleg_decidir',common,dict(_extracao_id=x,_decisao='aprovar'))
check('03 usuario comum nao decide pela RPC',s==403 and b['code']=='42501',b)
s,b=request('POST','/rpc/oe_eleg_decidir',collector,dict(_extracao_id=x,_decisao='aprovar'))
check('04 coletor nao executa a RPC',s==403 and b['code']=='42501',b)
s,b=request('POST','/rpc/oe_eleg_decidir',cur,dict(_extracao_id=x,_decisao='aprovar'))
check('05 curadora decide pela RPC atomica',s==200 and b['status_proposta']=='aprovado',b)
e=b['elegibilidade_id']
s,b=request('GET',f'/oe_proposta_decisao?extracao_id=eq.{x}',cur)
check('06 RPC gravou uma unica decisao com autoria humana e proposta original',s==200 and len(b)==1 and b[0]['decidido_por']=='00000000-0000-0000-0000-00000000c001' and b[0]['proposta']['status']=='pendente',b)
for auth,who in [(cur,'curadora'),(collector,'coletor')]:
    s,b=request('POST','/oe_elegibilidade_evidencia',auth,dict(elegibilidade_id=e,url='https://exemplo.test/tardia.pdf',trecho='trecho sem revisao'))
    check('07 '+who+' nao junta evidencia depois da confirmacao',s==403 and b['code']=='42501',b)
s,b=request('POST','/oe_elegibilidade',cur,dict(id='00000000-0000-0000-0000-00000000ab02',edital_id='00000000-0000-0000-0000-0000000000e4',tipo_participante='empresa',papel='parceira',natureza='privada_com_fins_lucrativos',estado='nao_informado'))
check('07b curadora pode criar classificacao proposta',s==201,b)
s,b=request('PATCH','/oe_elegibilidade?id=eq.00000000-0000-0000-0000-00000000ab02',cur,dict(status='confirmado'))
check('07c curadora nao confirma matriz por PATCH direto',s==403 and b['code']=='42501',b)
s,b=request('POST','/oe_proposta_decisao',cur,dict(campo='elegibilidade_participante',extracao_id=x,edital_id='00000000-0000-0000-0000-0000000000e4',decisao='rejeitar',motivo='Registro fabricado pela API',proposta={},decidido_por='00000000-0000-0000-0000-00000000c001'))
check('08 API nao fabrica registro de decisao',s==403 and b['code']=='42501',b)
s,b=request('GET','/oe_extracao?select=id',common)
check('09 usuario comum nao le propostas',s==200 and b==[],b)
s,b=request('GET','/oe_elegibilidade',None)
check('10 visitante nao le matriz',s==401,b)
s,b=request('GET','/oe_extracao?campo=eq.contrapartida_estruturada',collector)
assert s==200
active=next(r for r in b if not json.loads(r['valor']).get('superado'))
superado=next(r for r in b if json.loads(r['valor']).get('superado'))
s,b=request('POST','/rpc/oe_contrapartida_decidir',cur,dict(_extracao_id=active['id'],_decisao='aprovar',_conferido=True))
check('11 contrapartida vigente persiste pela RPC existente no oe_extracao',s==200 and b['status_proposta']=='aprovado',b)
s,b=request('POST','/rpc/oe_contrapartida_decidir',cur,dict(_extracao_id=superado['id'],_decisao='aprovar',_conferido=True))
check('12 contrapartida superada e recusada via HTTP',s==409 and b['code']=='PT409',b)
s,b=request('GET',f"/oe_extracao?id=eq.{active['id']}",cur)
check('13 contrapartida aprovada preserva integralmente o valor e os nulos originais',s==200 and b[0]['valor']==active['valor'] and b[0]['status']=='aprovado',b)
x2='00000000-0000-0000-0000-00000000aa03'
s,b=request('POST','/oe_extracao',cur,dict(id=x2,edital_id='00000000-0000-0000-0000-0000000000e4',campo='elegibilidade_participante',confianca='alta',url_origem='https://exemplo.test/e4.pdf',valor=json.dumps(dict(tipo_participante='empresa',papel='executora',natureza='privada_com_fins_lucrativos',estado='permitido',forma='direta',evidencia='Empresas podem executar'))))
assert s==201,b
s,b=request('POST','/rpc/oe_eleg_decidir',cur,dict(_extracao_id=x2,_decisao='aprovar',_evidencias=[dict(url='https://exemplo.test/segunda.pdf',trecho='   ')]))
check('14 evidencia invalida recusa a RPC atomica via HTTP',s==400 and b['code']=='23514',b)
s,b=request('GET',f'/oe_extracao?id=eq.{x2}',cur)
check('15 apos falha da RPC, a proposta permanece pendente',s==200 and b[0]['status']=='pendente' and b[0]['revisado_por'] is None,b)
s,b=request('GET','/oe_elegibilidade?edital_id=eq.00000000-0000-0000-0000-0000000000e4&papel=eq.executora',cur)
check('16 apos falha da RPC, nenhuma classificacao parcial ficou gravada',s==200 and b==[],b)
pathlib.Path(folder,'resultado-api.json').write_text(json.dumps(dict(testes=len(checks),passaram=len(checks),casos=checks),ensure_ascii=False,indent=2))
print(f'{len(checks)} de {len(checks)} testes HTTP passaram')
