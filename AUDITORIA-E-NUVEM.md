# Auditoria da base + como fica para outras pessoas usarem

## Conferência feita (2026-12-11)
- 30.658 declarações · 217.202 códigos citados · 195.798 códigos únicos (marca+código)
- 466 marcas · 0 registros órfãos · 0 declarações vazias
- Fontes: Hifi 26.421 · Hengst 1.984 · Tecfil 1.799 · Mahle 454 declarações
- 14.156 códigos aparecem em 2+ planilhas = as planilhas estão vinculadas entre si
  (é isso que faz buscar um código Tecfil e achar Wega/Mahle/Mann da outra planilha)
- A base da versão online é idêntica à local (mesmos 30.658 / 217.202)

## Onde os dados moram (importante)
1. **Versão local (tablet na loja)**: banco no PC. Se apagar, some.
2. **Versão online publicada (Vercel/Netlify)**: a base vai DENTRO do site.
   Depois de publicar, pode apagar do PC que o site continua no ar para
   qualquer pessoa, de qualquer lugar. Limite: planilha nova = gerar base
   nova e redeployar.
3. **Banco na nuvem (Supabase) — o jeito certo para crescer**: base mora no
   Supabase, o site só consulta. Atualizar planilha não exige redeploy,
   pedidos de investigação ficam centralizados, e só admin logado altera.
   Arquivos prontos nesta pasta: `supabase-schema.sql` (tabelas + segurança:
   público só lê, admin escreve), `importar_supabase.py` (sobe a base
   inteira), `config.js` (colar URL + chave pública). Se a nuvem cair, o
   site cai automaticamente para a base embutida.

## Passo a passo da nuvem (grátis)
1. supabase.com → New project (nome: filtrosmart)
2. SQL Editor → colar `supabase-schema.sql` → Run
3. No PC: rodar `importar_supabase.py` com URL + chave service_role
   (Settings → API; a service_role NUNCA vai no chat nem no site)
4. Colar URL + chave anon (pública) no `config.js` e redeployar na Vercel
