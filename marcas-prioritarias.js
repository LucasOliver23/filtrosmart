// FiltroSmart — marcas principais, aliases e catálogos oficiais.
// Edite aqui: ordem das marcas que aparecem primeiro na busca e os links
// oficiais. {codigo} no link = código do item, já preenchido na abertura.
// busca:true  -> link já abre a busca/produto daquele código no site oficial
// busca:false -> abre o catálogo/site oficial (o código é copiado antes,
//                para colar na busca de lá). Nunca afirmamos confirmação
//                automática: quem confere é a pessoa, no catálogo oficial.
// url:null    -> ainda sem site oficial verificado (aguardando lista do dono)
(function (global) {
  "use strict";

  // Ordem exata pedida pelo Lucas em 2026-12-11.
  var MARCAS_PRINCIPAIS = [
    "Tecfil", "Wega", "Mahle", "Mann", "Donaldson", "Fleetguard",
    "Unifilter", "Automotiv", "Hengst", "UFI", "Motorfix",
    "Original Filter", "Turbo Filtros", "Hifi Filter", "Filtros Brasil"
  ];

  // Nome como vem na base/planilha -> marca principal.
  // Chave já normalizada (maiúsculas, sem acento, sem pontuação).
  var ALIASES = {
    "TECFIL": "Tecfil",
    "WEGA": "Wega",
    "MAHLE": "Mahle",
    "MANN": "Mann", "MANN FILTER": "Mann", "MANNFILTER": "Mann",
    "MANN EUROPA": "Mann", "MANN ARGENTINA": "Mann",
    "DONALDSON": "Donaldson",
    "FLEETGUARD": "Fleetguard",
    "UNIFILTER": "Unifilter",
    "AUTOMOTIV": "Automotiv", "AUTOMOTIV DO BRASIL": "Automotiv",
    "HENGST": "Hengst",
    "UFI": "UFI", "UFI FILTERS": "UFI",
    "MOTORFIX": "Motorfix",
    "ORIGINAL FILTER": "Original Filter",
    "TURBO FILTROS": "Turbo Filtros", "TURBO": "Turbo Filtros",
    "HIFI": "Hifi Filter", "HIFI FILTER": "Hifi Filter",
    "FILTROS BRASIL": "Filtros Brasil"
  };

  // Catálogos oficiais: verificados por busca web e conferidos com a lista
  // de sites oficiais que o Lucas mandou em 2026-12-11 (PDF de referências).
  // Onde o PDF traz só o site institucional, mantemos o catálogo/loja
  // oficial já verificado, que é onde a pessoa confere o código.
  var CATALOGOS_OFICIAIS = {
    // catalogo.tecfil.com.br é o catálogo oficial (páginas de produto
    // verificadas); URL de busca por código ainda não verificada.
    "Tecfil":        { url: "https://catalogo.tecfil.com.br/", busca: false },
    // Home oficial com busca rápida por código/conversão (verificado).
    "Wega":          { url: "https://en.wegamotors.com/", busca: false },
    // Domínio oficial do aftermarket verificado; busca por código pendente.
    "Mahle":         { url: "https://www.mahle-aftermarket.com/", busca: false },
    // Catálogo online oficial verificado (páginas de produto); busca direta
    // por código ainda não verificada.
    "Mann":          { url: "https://www.mann-filter.com/br-pt.html", busca: false },
    // Loja/cross-reference oficial verificada.
    "Donaldson":     { url: "https://shop.donaldson.com/", busca: false },
    // Padrão de produto verificado em vários códigos: /product/CODIGO
    "Fleetguard":    { url: "https://www.fleetguard.com/product/{codigo}", busca: true },
    // Site oficial da lista do Lucas: categoria de filtros da loja oficial.
    // Busca direta por código ainda não verificada: código é copiado.
    "Unifilter":     { url: "https://unifilter.com.br/product-category/filtros/", busca: false },
    // Página oficial de produtos verificada.
    "Automotiv":     { url: "https://www.automotivdobrasil.com.br/produtos", busca: false },
    // Busca oficial verificada: /en/search?q=CODIGO
    "Hengst":        { url: "https://www.hengst.com/en/search?q={codigo}", busca: true },
    // Catálogo aftermarket oficial citado pelo site do grupo; busca direta
    // por código ainda não verificada.
    "UFI":           { url: "https://www.ufi-aftermarket.com/", busca: false },
    // Site oficial com catálogo por linha verificado; busca por código pendente.
    "Motorfix":      { url: "https://www.motorfix.com.br/", busca: false },
    // Domínio consta no catálogo da marca; catálogo online não verificado.
    "Original Filter": { url: "https://www.originalfilter.com/", busca: false },
    // Domínio divulgado nos canais oficiais da marca; busca pendente.
    "Turbo Filtros": { url: "https://www.filtrosturbo.com.br/", busca: false },
    // E-catálogo oficial de referências cruzadas verificado.
    "Hifi Filter":   { url: "https://catalog.hifi-filter.com/en-GB/product-compatible", busca: false },
    // Domínio consta no catálogo da marca; busca online não verificada.
    "Filtros Brasil": { url: "https://www.filtrosbrasil.com.br/", busca: false }
  };

  // Logo de cada marca principal (arquivo em logos/, ao lado do index.html).
  // Obtidas em 2026-12-11 das fontes da lista do Lucas: site/kit de mídia
  // oficial quando entregou imagem (Hifi Filter, Filtros Brasil, Original
  // Filter, Turbo Filtros), diretório da lista (Wega/Seeklogo) ou página
  // que exibe a logo da marca; todas conferidas visualmente.
  // Unifilter e Automotiv: nenhuma fonte entregou logo limpa (a do
  // Seeklogo é da Uni Filter de motos, outra empresa) — ficam null e a
  // tela mostra o nome em texto estilizado, sem inventar logo.
  var LOGOS = {
    "Tecfil": "logos/tecfil.png",
    "Wega": "logos/wega.png",
    "Mahle": "logos/mahle.png",
    "Mann": "logos/mann.png",
    "Donaldson": "logos/donaldson.png",
    "Fleetguard": "logos/fleetguard.png",
    "Unifilter": null,
    "Automotiv": null,
    "Hengst": "logos/hengst.png",
    "UFI": "logos/ufi.svg",
    "Motorfix": "logos/motorfix.png",
    "Original Filter": "logos/original-filter.png",
    "Turbo Filtros": "logos/turbo-filtros.png",
    "Hifi Filter": "logos/hifi-filter.png",
    "Filtros Brasil": "logos/filtros-brasil.svg"
  };

  function normalizarMarca(nome) {
    return String(nome || "")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .toUpperCase()
      .replace(/\([^)]*\)/g, " ")          // "HIFI (INTERNO)" -> "HIFI"
      .replace(/[^A-Z0-9]+/g, " ")
      .trim().replace(/\s+/g, " ");
  }

  // Retorna o nome canônico da marca principal, ou null se não for principal.
  function marcaPrincipal(nome) {
    return ALIASES[normalizarMarca(nome)] || null;
  }

  function prioridade(nome) {
    var canonica = marcaPrincipal(nome);
    return canonica ? MARCAS_PRINCIPAIS.indexOf(canonica) : -1;
  }

  function normCodigo(codigo) {
    return String(codigo || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  }

  // Recebe grupos [{marca, codigos:[{codigo,papel,consultado}]}] (podendo vir
  // de várias declarações já consolidadas ou não) e devolve:
  // { principais:[...], resto:[...], totalCodigos, principaisCodigos }
  // - aliases da mesma marca principal são fundidos num grupo só;
  // - código repetido na mesma marca aparece uma vez;
  // - principais na ordem de MARCAS_PRINCIPAIS; dentro da marca, o código
  //   consultado primeiro e o resto em ordem alfabética estável;
  // - resto: OEM/original primeiro, depois alfabético. Nada é escondido:
  //   tudo que não é principal continua em `resto` (Mostrar todos).
  function organizarGrupos(grupos) {
    var porChave = new Map();
    (grupos || []).forEach(function (g) {
      var canonica = marcaPrincipal(g.marca);
      var exibicao = canonica || String(g.marca || "").trim();
      var chave = canonica ? "P:" + canonica : "O:" + normalizarMarca(g.marca);
      if (!porChave.has(chave)) {
        porChave.set(chave, { marca: exibicao, principal: !!canonica, codigos: [], vistos: new Set() });
      }
      var grupo = porChave.get(chave);
      (g.codigos || []).forEach(function (c) {
        var k = normCodigo(c.codigo);
        if (!k || grupo.vistos.has(k)) return;
        grupo.vistos.add(k);
        grupo.codigos.push(c);
      });
    });
    var todos = Array.from(porChave.values()).filter(function (g) { return g.codigos.length; });
    todos.forEach(function (g) {
      g.codigos.sort(function (a, b) {
        return (b.consultado ? 1 : 0) - (a.consultado ? 1 : 0) ||
               String(a.codigo).localeCompare(String(b.codigo), "pt-BR", { numeric: true });
      });
      delete g.vistos;
    });
    var principais = todos.filter(function (g) { return g.principal; })
      .sort(function (a, b) { return MARCAS_PRINCIPAIS.indexOf(a.marca) - MARCAS_PRINCIPAIS.indexOf(b.marca); });
    var resto = todos.filter(function (g) { return !g.principal; })
      .sort(function (a, b) {
        var oa = normalizarMarca(a.marca) === "OEM" ? 0 : 1;
        var ob = normalizarMarca(b.marca) === "OEM" ? 0 : 1;
        return oa - ob || a.marca.localeCompare(b.marca, "pt-BR");
      });
    var contar = function (lista) { return lista.reduce(function (n, g) { return n + g.codigos.length; }, 0); };
    return {
      principais: principais,
      resto: resto,
      principaisCodigos: contar(principais),
      totalCodigos: contar(todos),
      totalMarcas: todos.length
    };
  }

  // Grupos que devem ser RENDERIZADOS na tela.
  // Recolhido (estado inicial de toda busca): somente marcas principais —
  // os demais similares/OEM nem entram no DOM. Expandido: principais +
  // resto. Grupo sem marca principal: mostra todos (com aviso na tela).
  function gruposVisiveis(org, expandido) {
    if (!org || !org.principais || !org.principais.length) return (org && org.resto) || [];
    return expandido ? org.principais.concat(org.resto) : org.principais.slice();
  }

  // Itens do seletor único "Confirmar no catálogo oficial": marca + código
  // de tudo que está visível (principais no recolhido; todos no expandido).
  function itensConfirmacao(org, expandido) {
    var itens = [];
    gruposVisiveis(org, expandido).forEach(function (g) {
      (g.codigos || []).forEach(function (c) {
        itens.push({ marca: g.marca, codigo: c.codigo });
      });
    });
    return itens;
  }

  // Link oficial para conferir um item. Retorna null se a marca não tem
  // catálogo oficial verificado cadastrado.
  function linkOficial(marca, codigo) {
    var canonica = marcaPrincipal(marca);
    var entrada = canonica ? CATALOGOS_OFICIAIS[canonica] : null;
    if (!entrada || !entrada.url) return null;
    return {
      marca: canonica,
      busca: !!entrada.busca,
      url: entrada.url.replace("{codigo}", encodeURIComponent(String(codigo || "").trim()))
    };
  }

  // Caminho da logo da marca, ou null (texto estilizado na tela).
  function logoMarca(nome) {
    var canonica = marcaPrincipal(nome);
    return canonica ? (LOGOS[canonica] || null) : null;
  }

  var api = {
    MARCAS_PRINCIPAIS: MARCAS_PRINCIPAIS,
    LOGOS: LOGOS,
    logoMarca: logoMarca,
    ALIASES: ALIASES,
    CATALOGOS_OFICIAIS: CATALOGOS_OFICIAIS,
    normalizarMarca: normalizarMarca,
    marcaPrincipal: marcaPrincipal,
    prioridade: prioridade,
    organizarGrupos: organizarGrupos,
    gruposVisiveis: gruposVisiveis,
    itensConfirmacao: itensConfirmacao,
    linkOficial: linkOficial
  };
  global.FiltroSmartMarcas = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
