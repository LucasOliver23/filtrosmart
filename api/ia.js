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
//   GEMINI_MODEL    (opcional; padrão gemini-3.6-flash — o antigo
//                    gemini-2.0-flash foi desligado em 2026-06-01 na
//                    Gemini Developer API e responde 404; se essa
//                    variável existir na Vercel com o modelo antigo,
//                    apague ou troque pelo novo)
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
function extrairJson(texto) {
  const limpo = String(texto || "").replace(/```(?:json)?/gi, "").trim();
  const inicio = limpo.indexOf("{");
  const fim = limpo.lastIndexOf("}");
  if (inicio < 0 || fim <= inicio) return null;
  try {
    return JSON.parse(limpo.slice(inicio, fim + 1));
  } catch (e) {
    return null;
  }
}

function prompt(codigo) {
  return [
    "Você ajuda um conversor de filtros automotivos brasileiro.",
    "O código de filtro \"" + codigo + "\" não está na base do app.",
    "Procure em catálogos e sites de fabricantes de filtros (Tecfil, Wega,",
    "Mahle, Mann-Filter, Donaldson, Fleetguard, Hengst, UFI, Hifi Filter,",
    "Fram, Bosch, Parker, Baldwin, Wix etc.) referências cruzadas /",
    "equivalentes desse código.",
    "Regras obrigatórias:",
    "- NÃO invente: só liste candidato que você viu numa fonte concreta.",
    "- Cada candidato precisa da URL https da página do catálogo ou do",
    "  fabricante onde a equivalência aparece (nunca página de busca).",
    "- Sem fonte concreta, devolva lista vazia. Lista vazia é melhor",
    "  que palpite.",
    "- Não repita o próprio código pesquisado como se fosse equivalente,",
    "  salvo se a fonte disser a marca dele (aí informe a marca).",
    "Responda SOMENTE com JSON neste formato:",
    "{\"candidatos\":[{\"marca\":\"...\",\"codigo\":\"...\",",
    "\"fonte\":\"https://...\",\"trecho\":\"o que a fonte diz, curto\"}]}",
  ].join("\n");
}

async function chamarGemini(codigo, chave) {
  const modelo = process.env.GEMINI_MODEL || MODELO_GEMINI_PADRAO;
  const url = "https://generativelanguage.googleapis.com/v1beta/models/" +
    encodeURIComponent(modelo) + ":generateContent";
  const controle = new AbortController();
  const timer = setTimeout(() => controle.abort(), 25000);
  try {
    const resp = await fetch(url, {
      method: "POST",
      signal: controle.signal,
      headers: { "Content-Type": "application/json", "x-goog-api-key": chave },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt(codigo) }] }],
        // Busca do Google (grounding): o modelo consulta a internet de
        // verdade em vez de responder só de memória.
        tools: [{ google_search: {} }],
        generationConfig: { temperature: 0.1 },
      }),
    });
    if (!resp.ok) throw erroProvedor("gemini", resp.status);
    const dados = await resp.json();
    const parte = dados && dados.candidates && dados.candidates[0] &&
      dados.candidates[0].content && dados.candidates[0].content.parts;
    const texto = Array.isArray(parte)
      ? parte.map(p => p.text || "").join("\n") : "";
    const json = extrairJson(texto);
    return validarCandidatos(json && json.candidatos, codigo);
  } catch (e) {
    if (e && e.erroProvedor) throw e;
    throw erroProvedor("gemini", e && e.name === "AbortError" ? "timeout" : "rede");
  } finally {
    clearTimeout(timer);
  }
}

async function chamarGroq(codigo, chave) {
  const modelo = process.env.GROQ_MODEL || "openai/gpt-oss-20b";
  const controle = new AbortController();
  const timer = setTimeout(() => controle.abort(), 25000);
  try {
    const resp = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      signal: controle.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + chave,
      },
      body: JSON.stringify({
        model: modelo,
        temperature: 0.1,
        messages: [
          { role: "system", content: "Responda somente com o JSON pedido, sem inventar." },
          { role: "user", content: prompt(codigo) },
        ],
      }),
    });
    if (!resp.ok) throw erroProvedor("groq", resp.status);
    const dados = await resp.json();
    const texto = dados && dados.choices && dados.choices[0] &&
      dados.choices[0].message && dados.choices[0].message.content;
    const json = extrairJson(texto);
    return validarCandidatos(json && json.candidatos, codigo);
  } catch (e) {
    if (e && e.erroProvedor) throw e;
    throw erroProvedor("groq", e && e.name === "AbortError" ? "timeout" : "rede");
  } finally {
    clearTimeout(timer);
  }
}

async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    return res.status(405).json({ erro: "Use POST com { codigo }" });
  }
  let corpo = req.body;
  if (typeof corpo === "string") {
    try { corpo = JSON.parse(corpo); } catch (e) { corpo = {}; }
  }
  const codigo = textoLimpo(corpo && corpo.codigo, 40).toUpperCase();
  if (!codigo || !/[A-Z0-9]/.test(codigo)) {
    return res.status(400).json({ erro: "Informe o código do filtro" });
  }

  const chaveGemini = process.env.GEMINI_API_KEY;
  const chaveGroq = process.env.GROQ_API_KEY;
  if (!chaveGemini && !chaveGroq) {
    return res.status(200).json({
      configurada: false,
      provedor: null,
      navega: false,
      candidatos: [],
      aviso: "A IA de internet ainda não está ligada: falta cadastrar a " +
        "chave (GEMINI_API_KEY) nas variáveis de ambiente do projeto " +
        "FiltroSmart na Vercel.",
    });
  }

  try {
    if (chaveGemini) {
      const candidatos = await chamarGemini(codigo, chaveGemini);
      return res.status(200).json({
        configurada: true,
        provedor: "Gemini com busca do Google",
        navega: true,
        candidatos,
        aviso: candidatos.length
          ? "Candidato encontrado na internet, ainda não confirmado na base. Confira na fonte antes de vender como similar."
          : "A IA pesquisou e não achou candidato com fonte para esse código. Não vamos inventar um similar.",
      });
    }
    const candidatos = await chamarGroq(codigo, chaveGroq);
    return res.status(200).json({
      configurada: true,
      provedor: "Groq (sem navegação)",
      navega: false,
      candidatos,
      aviso: candidatos.length
        ? "Sugestão da IA a conferir na fonte: este provedor não navega na internet, então trate como pista, não como confirmação."
        : "A IA não achou candidato com fonte para esse código. Não vamos inventar um similar.",
    });
  } catch (e) {
    // Diagnóstico seguro: só "gemini 404" / "groq 429" / timeout / rede,
    // para o dono conferir sem expor chave nem corpo bruto do provedor.
    // O aviso que o cliente lê continua simples.
    const tecnico = e && /^(gemini|groq) (\d{3}|timeout|rede)$/.test(e.erroProvedor || "")
      ? e.erroProvedor : (chaveGemini ? "gemini" : "groq") + " rede";
    return res.status(200).json({
      configurada: true,
      provedor: chaveGemini ? "Gemini com busca do Google" : "Groq (sem navegação)",
      navega: !!chaveGemini,
      candidatos: [],
      erroProvedor: tecnico,
      aviso: "A IA de internet não respondeu agora. Use os parecidos da base ou peça a investigação.",
    });
  }
}

module.exports = handler;
module.exports.validarCandidatos = validarCandidatos;
module.exports.extrairJson = extrairJson;
module.exports.MODELO_GEMINI_PADRAO = MODELO_GEMINI_PADRAO;
    
