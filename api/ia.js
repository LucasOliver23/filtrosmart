// FiltroSmart Online — IA pesquisar na internet SEM abrir páginas para o
// cliente e SEM inventar similar (pedido do Lucas, 2026-12-11).
//
// Função serverless da Vercel: POST /api/ia  { "codigo": "HS090GN" }
// Resposta: { configurada, provedor, navega, candidatos, aviso }
//   candidatos: [{ marca, codigo, fonte, trecho }] — somente com fonte.
//
// A chave fica SÓ no ambiente do projeto FiltroSmart na Vercel
// (Settings → Environment Variables), nunca no código nem no navegador,
// e nunca deve ser enviada no chat:
//   GEMINI_API_KEY  (preferida: usa a busca do Google do Gemini,
//                    "grounding", então o modelo consulta a internet)
//   GEMINI_MODEL    (opcional; se definido, é tentado primeiro. Sem
//                    ele, a cadeia é gemini-3.6-flash ->
//                    gemini-3.1-flash-lite -> gemini-2.5-flash, com
//                    fallback automático em 429 (cota do modelo) e
//                    404 (modelo desligado, como o antigo
//                    gemini-2.0-flash). Erro de chave 400/403 para
//                    na hora, sem tentar os outros modelos)
//   GROQ_API_KEY    (alternativa SEM navegação: é só o conhecimento do
//                    modelo, por isso a tela rotula como sugestão a
//                    conferir na fonte)
//   GROQ_MODEL      (opcional; padrão openai/gpt-oss-20b)
// Sem nenhuma chave: responde configurada:false e o app mostra os
// parecidos da própria base + o pedido de investigação, com aviso
// honesto. Candidato sem fonte (URL https de catálogo/fabricante) é
// descartado aqui no servidor — a tela nunca recebe palpite sem fonte,
// e nada aqui afirma equivalência: é candidato a conferir.

"use strict";

const MODELO_GEMINI_PADRAO = "gemini-3.6-flash";
// Cadeia de fallback: cota (429) é por modelo/projeto, então quando o
// principal estoura o limite os seguintes ainda podem responder.
const MODELOS_GEMINI = [
  MODELO_GEMINI_PADRAO, "gemini-3.1-flash-lite", "gemini-2.5-flash",
];
function modelosGemini() {
  const preferido = (process.env.GEMINI_MODEL || "").trim();
  const lista = preferido ? [preferido].concat(MODELOS_GEMINI) : MODELOS_GEMINI.slice();
  return lista.filter((m, i) => lista.indexOf(m) === i);
}

// Erro seguro para diagnóstico: só provedor + código HTTP (ou
// timeout/rede). Nunca chave, nunca corpo bruto do provedor.
function erroProvedor(provedor, detalhe) {
  const e = new Error(provedor + " " + detalhe);
  e.erroProvedor = provedor + " " + detalhe;
  return e;
}

const HOSTS_BUSCA = [
  "google.com", "www.google.com", "bing.com", "www.bing.com",
  "duckduckgo.com", "search.yahoo.com", "youtube.com", "www.youtube.com",
];

function textoLimpo(valor, maximo) {
  return String(valor == null ? "" : valor)
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maximo);
}

// Valida a lista que o modelo devolveu. Só passa candidato com marca,
// código plausível e fonte https que não seja página de busca.
// Devolve no máximo 8, sem repetir marca+código.
function validarCandidatos(brutos, codigoPesquisado) {
  if (!Array.isArray(brutos)) return [];
  const vistos = new Set();
  const saida = [];
  for (const item of brutos) {
    if (!item || typeof item !== "object") continue;
    const marca = textoLimpo(item.marca, 60);
    const codigo = textoLimpo(item.codigo, 40);
    const fonteBruta = textoLimpo(item.fonte, 500);
    const trecho = textoLimpo(item.trecho || item.obs || "", 240);
    if (!marca || !codigo || !fonteBruta) continue; // sem fonte: fora
    if (!/^[A-Za-z0-9][A-Za-z0-9 .\/_-]*$/.test(codigo)) continue;
    if (!/[0-9]/.test(codigo)) continue;
    // Código interno de planilha da Hifi nunca é candidato.
    if (/hifi/i.test(marca) && /^HF\d+$/i.test(codigo.replace(/[^A-Za-z0-9]/g, ""))) continue;
    let fonte;
    try {
      fonte = new URL(fonteBruta);
    } catch (e) {
      continue;
    }
    if (fonte.protocol !== "https:") continue;
    if (HOSTS_BUSCA.includes(fonte.hostname.toLowerCase())) continue;
    const chave = (marca + "|" + codigo).toUpperCase().replace(/[^A-Z0-9|]/g, "");
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    saida.push({ marca, codigo, fonte: fonte.toString(), trecho });
    if (saida.length >= 8) break;
  }
  return saida;
}

// Extrai o JSON da resposta do modelo (com ou sem cerca ```json).
