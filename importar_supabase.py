"""Sobe a base inteira (base.json.gz) para o Supabase. Rode uma vez.

Uso (no seu PC, nunca cole a chave no chat):
  set SUPABASE_URL=https://SEU-PROJETO.supabase.co
  set SUPABASE_SERVICE_KEY=sua-chave-service-role
  python importar_supabase.py
"""
import gzip, json, os, re, urllib.request

URL = os.environ["SUPABASE_URL"].rstrip("/")
KEY = os.environ["SUPABASE_SERVICE_KEY"]
PAPEIS = ["base", "concorrente", "OEM", "kit", "interno"]
norm = lambda s: re.sub(r"[^A-Z0-9]", "", str(s).upper())

B = json.loads(gzip.decompress(open("base.json.gz", "rb").read()))

def enviar(tabela, linhas):
    for i in range(0, len(linhas), 1000):
        lote = linhas[i:i + 1000]
        req = urllib.request.Request(
            f"{URL}/rest/v1/{tabela}", data=json.dumps(lote).encode(),
            headers={"apikey": KEY, "Authorization": f"Bearer {KEY}",
                     "Content-Type": "application/json",
                     "Prefer": "resolution=merge-duplicates"}, method="POST")
        urllib.request.urlopen(req, timeout=60).read()
        print(tabela, min(i + 1000, len(linhas)), "/", len(linhas))

enviar("declaracoes", [
    {"id": i + 1, "marca_base": B["marcas"][d[0]], "codigo_base": d[1],
     "codigo_norm": norm(d[1]), "tipo": d[2], "descricao": d[3],
     "fonte": B["fontes"][d[4]]} for i, d in enumerate(B["decl"])])
enviar("membros", [
    {"declaracao_id": i + 1, "marca": B["marcas"][m[0]], "codigo": m[1],
     "codigo_norm": norm(m[1]), "papel": PAPEIS[m[2]]}
    for i, ms in enumerate(B["membros"]) for m in ms])
print("Base na nuvem OK:", len(B["decl"]), "declarações")
