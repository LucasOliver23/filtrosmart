# FiltroSmart Online

Sistema de similares que abre no navegador de qualquer lugar (tablet, celular, PC),
sem servidor ligado: a base inteira (~1 MB compactada) carrega no navegador e a
busca roda local. Sem vínculo com empresa no nome/tela.

## Publicar (grátis, 2 minutos)
Opção Vercel (igual ao painel):
1. vercel.com → Add New → Project
2. Importe a pasta `filtrosmart-online` (ou suba no GitHub e importe o repositório)
3. Deploy. Sai um endereço tipo `filtrosmart.vercel.app` — é só abrir no tablet
   e adicionar à tela inicial.

Opção Netlify: app.netlify.com/drop → arrastar a pasta.

## Atualizar a base
Planilha nova: gerar novo `base.json.gz` e redeployar. Na versão local (tablet
na loja) continua o envio pela aba Planilhas.
