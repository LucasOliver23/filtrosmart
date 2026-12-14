// POST /api/cruzar {codigo}
// Agente de cruzamento: pesquisa o código nos catálogos oficiais que
// aceitam busca, extrai os códigos achados e volta a pesquisar cada
// código novo em todos os catálogos, até fechar o cruzamento
// (nenhum código novo) ou bater o limite de rodadas/tempo.
// Só entra código que apareceu na página oficial (com fonte); nada
// é inventado. Se SUPABASE_SERVICE_ROLE_KEY estiver na Vercel, o
// cruzamento é salvo na base (fonte "cruzamento-oficial").
const norm = c => String(c || "").toUpperCase().replace(/\s+/g, "").trim();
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

// Cada fonte: monta a busca e extrai [{marca,codigo}] da página.
const FONTES = [
  { marca: "Motorfix",
    url: c => "https://www.motorfix.com.br/?s=" + encodeURIComponent(c),
    extrair(html, cod) {
      let t = texto(html).replace(/&nbsp;/g, " ").replace(/([A-Z0-9])C[óo]digo/g, "$1 Código");
      const ini = t.indexOf("Resultados da busca:");
      if (ini >= 0) t = t.slice(ini, ini + 600);
      // Só aceita se o código pesquisado é o título, original ou similar
      // DESTE produto — busca que traz outro filtro não entra.
      const cabeca = t.split(/ALGUMAS APLICA/i)[0];
      if (!norm(cabeca).includes(norm(cod))) return [];
      const achados = [];
      const re = /C[óo]digo (?:original|similar):\s*([A-ZÀ-Ú][A-ZÀ-Ú ]{1,25}?):\s*([A-Z0-9][A-Z0-9./-]{2,20})/gi;
      let m;
      while ((m = re.exec(t))) { if (!/APLICA/i.test(m[1]) && /\d/.test(m[2])) achados.push({ marca: limpo(m[1]), codigo: limpo(m[2]) }); }
      // Formato sem marca: "Código original: 53C0066 Código similar: TEH-0066, SH 60659"
      const orig = t.match(/C[óo]digo original:\s*([A-Z0-9][A-Z0-9./-]{2,20})/i);
      const sim = t.match(/C[óo]digo similar:\s*([^A]+?)(?=ALGUMAS|APLICA|$)/i);
      if (orig && /\d/.test(orig[1]) && !achados.some(a => norm(a.codigo) === norm(orig[1])))
        achados.push({ marca: "ORIGINAL", codigo: limpo(orig[1]) });
      if (sim) for (const parte of sim[1].split(",")) {
        const c = limpo(parte).replace(/\s+/g, "");
        if (/^[A-Z]{1,4}-?\d{3,}$/.test(c) && !achados.some(a => norm(a.codigo) === norm(c)))
          achados.push({ marca: "SIMILAR", codigo: c });
      }
      // Título do produto Motorfix logo após "Resultados da busca: CODIGO TITULO"
      const tit = t.match(/Resultados da busca:\s*\S+\s+([A-Z]{1,4}\d{3,5}[A-Z]?)\b/i);
      if (tit && achados.length) achados.push({ marca: "MOTORFIX", codigo: tit[1].toUpperCase() });
      return achados;
    } },
  { marca: "Tecfil",
    url: c => "https://catalogo.tecfil.com.br/busca?termo=" + encodeURIComponent(c),
    extrair(html, cod) {
      if (!norm(texto(html)).includes(norm(cod))) return [];
      const achados = [], vistos = new Set();
      const re = /\/produto\/([A-Z]{1,4}\d{3,5}[A-Z]?)\b/gi;
      let m;
      while ((m = re.exec(html)) && achados.length < 6) {
        const c = m[1].toUpperCase();
        if (!vistos.has(c)) { vistos.add(c); achados.push({ marca: "TECFIL", codigo: c }); }
      }
      return achados;
    } },
  { marca: "Unifilter",
    url: c => "https://unifilter.com.br/?s=" + encodeURIComponent(c) + "&post_type=product",
    extrair(html, cod) {
      if (!norm(texto(html)).includes(norm(cod))) return [];
      const achados = [], vistos = new Set();
      const re = /\/produto\/([a-z0-9-]{4,25})\//gi;
      let m;
      while ((m = re.exec(html)) && achados.length < 6) {
        const c = m[1].toUpperCase().replace(/-/g, "");
        if (/\d/.test(c) && !vistos.has(c)) { vistos.add(c); achados.push({ marca: "UNIFILTER", codigo: c }); }
      }
      return achados;
    } },
  { marca: "Turbo Filtros",
    url: c => "https://www.filtrosturbo.com.br/?s=" + encodeURIComponent(c),
    extrair(html, cod) {
      const t = texto(html);
      if (!norm(t).includes(norm(cod))) return [];
      const achados = [], vistos = new Set();
      const re = /\b(TB[A-Z]?\d{3,5})\b/g;
      let m;
      while ((m = re.exec(t)) && achados.length < 6) {
        if (!vistos.has(m[1])) { vistos.add(m[1]); achados.push({ marca: "TURBO FILTROS", codigo: m[1] }); }
      }
      return achados;
    } },
  { marca: "Fleetguard",
    url: c => "https://www.fleetguard.com/product/" + encodeURIComponent(c),
    extrair(html, cod) {
      return norm(texto(html)).includes(norm(cod))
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
