import re,glob,json,sys
keys=[]
pat=re.compile(r"""\bt\(\s*(['"])((?:\\.|(?!\1).)*)\1""")
patp=re.compile(r"""\btp\([^,]+,\s*(['"])((?:\\.|(?!\1).)*)\1\s*,\s*(['"])((?:\\.|(?!\3).)*)\3""")
cond=re.compile(r"""\bt\(\s*[^()?]*?\?\s*(['"])((?:\\.|(?!\1).)*)\1\s*:\s*(['"])((?:\\.|(?!\3).)*)\3""")
for p in glob.glob('src/**/*.ts*',recursive=True):
    s=open(p).read()
    for m in pat.finditer(s): keys.append(m.group(2))
    for m in patp.finditer(s): keys+= [m.group(2),m.group(4)]
    for m in cond.finditer(s): keys+= [m.group(2),m.group(4)]
# RULES and DEMO labels and LABELS
for p in ['src/app/(tabs)/perfil.tsx']:
    s=open(p).read()
    keys+=re.findall(r"\b[ts]: '([^']+)'",s)
keys+=['A liquidez da pool cresceu 50% ou mais (e pelo menos US$ 20 mil) desde a leitura anterior.','A liquidez caiu 40% ou mais (e pelo menos US$ 10 mil) desde a leitura anterior.','Pool com menos de 1 hora, pelo menos US$ 50 mil de liquidez e volume da hora maior que a liquidez.','Preço caiu 20% ou mais em 1 hora, com pelo menos 1,5 vendedor para cada comprador.','Preço subiu 50% ou mais em 1 hora, com pelo menos 100 compradores.','O volume de 1 hora passou de 5 vezes a liquidez da pool: pode ser negociação repetida entre poucas carteiras.']
keys+=['CARTEIRA COMUM','POOL','CURVA','STAKING','BLOQUEIO','MULTISIG','PROGRAMA','CONTA DE PROGRAMA','CORRETORA']
keys+=['Exemplo · Solana 1','Exemplo · Solana 2','Exemplo · Solana 3','Carteira','Raio-X','Pistas','Perfil','Carteira {n}','Principal']
out=[]
for k in keys:
    k=k.replace("\\'","'").replace('\\"','"')
    if k not in out and re.search(r'[A-Za-zÀ-ú]', k): out.append(k)
json.dump(out,open(sys.argv[1],'w'),ensure_ascii=False,indent=0)
print(len(out))
