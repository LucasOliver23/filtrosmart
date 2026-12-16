// POST /api/cruzar {codigo}
// Agente de cruzamento: pesquisa o código nos catálogos oficiais que
// aceitam busca, extrai os códigos achados e volta a pesquisar cada
// código novo em todos os catálogos, até fechar o cruzamento
// (nenhum código novo) ou bater o limite de rodadas/tempo.
// Só entra código que apareceu na página oficial (com fonte); nada
// é inventado. Se SUPABASE_SERVICE_ROLE_KEY estiver na Vercel, o
// cruzamento é salvo na base (fonte "cruzamento-oficial").
const norm = c => String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const limpo = c => String(c || "").replace(/\s+/g, " ").trim().toUpperCase();

async function pegar(url, prazo) {
  const resta = prazo - Date.now();
  if (resta <= 0) return null;
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), Math.min(12000, resta));
  try {
    const r = await fetch(url, { signal: ctl.signal, redirect: "follow",
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" } });
    if (!r.ok) return null;
    return { url: r.url, html: await r.text() };
  } catch (e) { return null; } finally { clearTimeout(t); }
}

const texto = html => html.replace(/<script[\s\S]*?<\/script>/gi, " ")
  .replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ")
  .replace(/&nbsp;/g, " ").replace(/\s+/g, " ");


// Token EXATO: candidato [A-Z0-9]+([/.-][A-Z0-9]+)* normalizado igual
// ao código. Substring na página inteira NÃO vale: o título da busca
// ecoa o termo ("Você pesquisou por SJ14288") e fazia qualquer página
// "citar" o código, salvando os 6 primeiros produtos genéricos
// (Unifilter FSJS1/FSJS2/... no SJ14288). Citação tem que estar no
// segmento do produto.
const citaExato = (trecho, cod) => {
  const alvo = norm(cod);
  return (String(trecho || "").toUpperCase()
    .match(/[A-Z0-9]+(?:[/.-][A-Z0-9]+)*/g) || [])
    .some(t => norm(t) === alvo);
};
// Segmentos por link de produto: texto do link até o próximo produto.
const segmentosProduto = (html, reLink) => {
  const ms = [...html.matchAll(reLink)];
  return ms.map((m, i) => ({ codigo: m[1].toUpperCase().replace(/-/g, ""),
    trecho: texto(html.slice(m.index, i + 1 < ms.length ? ms[i + 1].index : undefined)) }));
};

// Cada fonte: monta a busca e extrai [{marca,codigo}] da página.
const FONTES = [
  { marca: "Motorfix",
    url: c => "https://www.motorfix.com.br/?s=" + encodeURIComponent(c),
    extrair(html, cod) {
      // Página de busca pode trazer VÁRIOS produtos (ex.: SJ14288 traz
      // ACM353CA, ACM488CA e ACM288CA). Cada produto é analisado
      // separado: só entra se o código pesquisado é token EXATO no
      // título, original ou similar DELE (BSJ14288 não é SJ14288).
      // "Código original:"/"Código similar:" são rótulos, nunca marca
      // (original vazio fazia "CÓDIGO SIMILAR" virar marca).
      let t = texto(html).replace(/&nbsp;/g, " ").replace(/&#\d+;/g, " ")
        .replace(/([A-Z0-9])C[óo]digo/g, "$1 Código");
      const ini = t.indexOf("Resultados da busca:");
      if (ini >= 0) t = t.slice(ini);
      const alvo = norm(cod);
      // Marca inferida só por prefixo conhecido e inequívoco; resto
      // fica "SIMILAR"/"ORIGINAL", sem inventar marca.
      const inferir = c =>
        /^AC[AP]\d|^PS[CL]\d|^ARL\d|^ARS\d|^AS\d|^GI\d/.test(c) ? "TECFIL" :
        /^AKX\d|^WAP\d|^WO\d|^JFO\d/.test(c) ? "WEGA" :
        /^CUK\d|^WK\d|^W\d{3}/.test(c) ? "MANN" :
        /^AF\d{4}/.test(c) ? "FLEETGUARD" : null;
      const achados = [], vistos = new Set();
      const add = (marca, codigo) => {
        const c = limpo(codigo).replace(/\s+/g, "");
        if (!/\d/.test(c) || /^(CODIGO|CÓDIGO)/.test(norm(marca))) return;
        const k = norm(marca + c);
        if (!vistos.has(k)) { vistos.add(k); achados.push({ marca, codigo: c }); }
      };
      // Lista de códigos de um rótulo: "TECFIL: PSC874 | WEGA: FCD2173",
      // "NISSAN: 1640000Q2M,1640000Q3K" ou "ACA614, AKX4595, SJ14288".
      const lista = (trecho, padrao) => {
        const pares = [...trecho.matchAll(/([A-ZÀ-Ú][A-ZÀ-Ú ]{1,25}?):\s*([A-Z0-9][A-Z0-9./-]*(?:\s*,\s*[A-Z0-9][A-Z0-9./-]*)*)/g)]
          .filter(m => !/CODIGO|CÓDIGO|APLICA/i.test(m[1]));
        if (pares.length) for (const m of pares)
          for (const c of m[2].split(",")) add(limpo(m[1]), c);
        else for (const parte of trecho.replace(/\b([A-Z]{1,4})\s+(\d{3,})\b/g, "$1$2").split(/[,|]/)) {
          const c = limpo(parte).split(/\s+/)[0] || "";
          if (/^[A-Z0-9][A-Z0-9./-]{2,}$/.test(c)) add(inferir(c) || padrao, c);
        }
      };
      // Produtos: título (sufixo de até 2 letras: ACM288CA) + data/
      // Código/Câmbio. Campo "Câmbio: CVT/ QR025" é a TRANSMISSÃO,
      // nunca o produto: QR025 vinha como título Motorfix e o certo
      // MFC193 (antes do campo Câmbio) sumia (caso Lucas WFC-257).
      const reTit = /(?:^|\s)([A-Z]{1,4}\d{3,5}[A-Z]{0,2})\s+(?=\d{1,2}(?:st|nd|rd|th)\s|C[óo]digo|C[âa]mbio|Transmiss)/g;
      const titulos = [...t.matchAll(reTit)].filter(m =>
        !/(C[âa]mbio|Transmiss[ãa]o|Caixa)\s*:\s*(?:CVT|AT|MT|DSG|DCT)?\s*\/?\s*$/i
          .test(t.slice(Math.max(0, m.index - 40), m.index + 1)));
      const segmentos = titulos.length
        ? titulos.map((m, i) => ({ titulo: m[1].toUpperCase(),
            corpo: t.slice(m.index, i + 1 < titulos.length ? titulos[i + 1].index : undefined) }))
        : [{ titulo: null, corpo: t }];
      for (const seg of segmentos) {
        // Remove o campo Câmbio/Transmissão inteiro: código de
        // transmissão não é similar nem prova de citação.
        const corpo = seg.corpo.split(/ALGUMAS APLICA/i)[0]
          .replace(/(C[âa]mbio|Transmiss[ãa]o|Caixa)\s*:[\s\S]*?(?=C[óo]digo original:|C[óo]digo similar:|$)/gi, " ");
        const orig = corpo.match(/C[óo]digo original:\s*([\s\S]*?)(?=C[óo]digo similar:|$)/i);
        const sim = corpo.match(/C[óo]digo similar:\s*([\s\S]*?)$/i);
        const tokens = [seg.titulo, ...((orig ? orig[1] : "") + "," + (sim ? sim[1] : ""))
          .split(/[,|:\s]+/)].filter(Boolean).map(norm);
        if (!tokens.includes(alvo)) continue; // token exato, sem substring
        if (seg.titulo) add("MOTORFIX", seg.titulo);
        if (orig) lista(orig[1], "ORIGINAL");
        if (sim) lista(sim[1], "SIMILAR");
      }
      return achados;
    } },
  { marca: "Tecfil",
    url: c => "https://catalogo.tecfil.com.br/busca?termo=" + encodeURIComponent(c),
    extrair(html, cod) {
      // Só produto cujo segmento cita o código exato (ou é ele mesmo).
      const achados = [], vistos = new Set();
      for (const seg of segmentosProduto(html, /\/produto\/([A-Z]{1,4}\d{3,5}[A-Z]?)\b/gi)) {
        if (achados.length >= 6) break;
        if (norm(seg.codigo) !== norm(cod) && !citaExato(seg.trecho, cod)) continue;
        if (!vistos.has(seg.codigo)) { vistos.add(seg.codigo);
          achados.push({ marca: "TECFIL", codigo: seg.codigo }); }
      }
      return achados;
    } },
  { marca: "Unifilter",
    url: c => "https://unifilter.com.br/?s=" + encodeURIComponent(c) + "&post_type=product",
    extrair(html, cod) {
      // Só produto cujo segmento cita o código exato, ou cujo slug é o
      // código com prefixo/sufixo Unifilter (UARS9840F p/ ARS9840).
      // Busca sem resultado devolve produtos genéricos: sem citação no
      // segmento, nada entra (FSJS1 etc. no SJ14288).
      const achados = [], vistos = new Set(), alvo = norm(cod);
      for (const seg of segmentosProduto(html, /\/produto\/([a-z0-9-]{4,25})\//gi)) {
        if (achados.length >= 6) break;
        const slug = norm(seg.codigo);
        const embute = slug === alvo || slug === "U" + alvo ||
          slug === alvo + "F" || slug === alvo + "P" ||
          slug === "U" + alvo + "F" || slug === "U" + alvo + "P";
        if (!embute && !citaExato(seg.trecho, cod)) continue;
        if (/\d/.test(seg.codigo) && !vistos.has(seg.codigo)) {
          vistos.add(seg.codigo);
          achados.push({ marca: "UNIFILTER", codigo: seg.codigo }); }
      }
      return achados;
    } },
  { marca: "Turbo Filtros",
    url: c => "https://www.filtrosturbo.com.br/?s=" + encodeURIComponent(c),
    extrair(html, cod) {
      // Código TB só entra se a janela ao redor dele cita o código
      // exato (não basta a página ecoar o termo da busca).
      const t = texto(html).replace(
        /(pesquisou por|resultados da busca|busca por|search results? for)\s*:?\s*[A-Z0-9./-]+/gi, " "),
        achados = [], vistos = new Set();
      for (const m of t.matchAll(/\b(TB[A-Z]?\d{3,5})\b/g)) {
        if (achados.length >= 6) break;
        const janela = t.slice(Math.max(0, m.index - 300), m.index + 300);
        if (norm(m[1]) !== norm(cod) && !citaExato(janela, cod)) continue;
        if (!vistos.has(m[1])) { vistos.add(m[1]);
          achados.push({ marca: "TURBO FILTROS", codigo: m[1] }); }
      }
      return achados;
    } },
  { marca: "Fleetguard",
    url: c => "https://www.fleetguard.com/product/" + encodeURIComponent(c),
    extrair(html, cod) {
      return citaExato(texto(html), cod)
        ? [{ marca: "FLEETGUARD", codigo: limpo(cod) }] : [];
    } },
];

async function cruzar(codigoInicial, prazo) {
  const encontrados = new Map(); // norm(marca+codigo) -> {marca,codigo,fonte}
  const pesquisados = new Set(); // norm(codigo) já buscado nos catálogos
  let fila = [limpo(codigoInicial)], rodadas = 0;
  const fontesVisitadas = [];
  while (fila.length && rodadas < 3 && Date.now() < prazo) {
    rodadas++;
    const novos = [];
    for (const cod of fila) {
      if (pesquisados.has(norm(cod))) continue;
      pesquisados.add(norm(cod));
      const resultados = await Promise.all(FONTES.map(async f => {
        const pg = await pegar(f.url(cod), prazo);
        fontesVisitadas.push({ catalogo: f.marca, codigo: cod, ok: !!pg });
        return pg ? f.extrair(pg.html, cod).map(a => ({ ...a, fonte: pg.url })) : [];
      }));
      for (const a of resultados.flat()) {
        const k = norm(a.marca + a.codigo);
        if (!encontrados.has(k)) {
          encontrados.set(k, a);
          // Não repesquisa código original/OEM: ele leva a outros
          // filtros do mesmo veículo que NÃO são similares.
          if (!pesquisados.has(norm(a.codigo)) && !/^(ORIGINAL|SUZUKI|CLAAS|LIUGONG|KOMATSU|XCMG|CATERPILLAR)$/i.test(a.marca)) novos.push(a.codigo);
        }
      }
    }
    fila = [...new Set(novos)];
  }
  return { encontrados: [...encontrados.values()], rodadas,
    fechou: fila.length === 0, fontesVisitadas };
}

async function salvarNaBase(codigoInicial, encontrados) {
  const url = process.env.SUPABASE_URL, chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chave || !encontrados.length) return false;
  const id = Date.now() % 9007199254740;
  const cab = { "Content-Type": "application/json", apikey: chave,
    Authorization: "Bearer " + chave, Prefer: "resolution=merge-duplicates" };
  try {
    let r = await fetch(url + "/rest/v1/declaracoes", { method: "POST", headers: cab,
      body: JSON.stringify([{ id, marca_base: "CRUZAMENTO", codigo_base: limpo(codigoInicial),
        codigo_norm: norm(codigoInicial), tipo: null, descricao: "Cruzamento catálogos oficiais",
        fonte: "cruzamento-oficial", linha: null }]) });
    if (!r.ok) return false;
    r = await fetch(url + "/rest/v1/membros", { method: "POST", headers: cab,
      body: JSON.stringify(encontrados.map(a => ({ declaracao_id: id, marca: a.marca,
        codigo: a.codigo, codigo_norm: norm(a.codigo), papel: "similar" }))) });
    return r.ok;
  } catch (e) { return false; }
}

async function handler(req, res) {
  const J = (c, o) => res.status(c).json(o);
  if (req.method !== "POST") return J(405, { erro: "Use POST {codigo}" });
  let corpo = req.body;
  if (typeof corpo === "string") { try { corpo = JSON.parse(corpo); } catch (e) { corpo = {}; } }
  const cod = limpo(corpo && corpo.codigo).slice(0, 40);
  if (!/[A-Z0-9]/.test(cod)) return J(400, { erro: "Informe o código do filtro" });
  const r = await cruzar(cod, Date.now() + 45000);
  const salvo = await salvarNaBase(cod, r.encontrados);
  return J(200, { codigo: cod, encontrados: r.encontrados, rodadas: r.rodadas,
    fechou: r.fechou, salvoNaBase: salvo,
    aviso: r.encontrados.length
      ? "Achado nos catálogos oficiais" + (salvo ? " e salvo na base." : ". Confira na fonte antes de vender.")
      : "Nenhum catálogo oficial pesquisável achou esse código." });
}
module.exports = handler;
Object.assign(module.exports, { cruzar, FONTES, norm });
