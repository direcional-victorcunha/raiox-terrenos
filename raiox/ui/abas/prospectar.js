// Aba "Prospectar": passos à esquerda (1 área de busca · 2 meta · 3 filtros e triagem), mapa com a
// barra de ferramentas (Escolher lote [L] · Marcar raio [R] · Isócrona [I] · Desenhar área [D]: clicar e ir),
// detalhe à direita e resultados embaixo (contadores, modo, tabela paginada do Python, CSV, KMZ).
// A tela não calcula nada: mostra o que vem do Python. O estado desta aba é só dela; só o
// terreno em foco (RaioX.foco) é compartilhado com as outras abas.
(function () {
  "use strict";
  const { el, fmt, COR, mostrarMsg, esconderMsg, chamar, parsearNumeroDigitado, carregandoLinha, listaOpcoes } = window.RaioX;
  const focoComum = window.RaioX.foco;

  const ROTULO_TIPO = { lote: "Lote", dupla: "Dupla", trinca: "Trinca" };
  const TECLAS = { l: "lote", r: "raio", i: "isocrona", d: "desenho" };
  const DICAS = {
    lote: "Clique num lote para escolhê-lo.",
    raio: "Clique no mapa para marcar o centro; arraste ou mude o raio para refazer.",
    isocrona: "Clique no mapa para marcar a origem (ou arraste o marcador). Mostra até onde se chega em 15, 30 e 1 h, sem trânsito real.",
    desenho: "Clique os cantos da área. Duplo clique ou “Fechar e calcular” termina."
  };
  // Colunas da lista de candidatos. padrao: aparece sempre; opcional: liga no menu "Colunas ▾".
  // "Escondido por" aparece sozinha quando os escondidos estão na lista.
  const COLUNAS = [
    { id: "cmp", rot: "☆", ordem: null, titulo: "Marcar para comparar" },
    { id: "tipo", rot: "Tipo", ordem: "tipo" },
    { id: "endereco", rot: "Endereço · SQL", ordem: "endereco" },
    { id: "zona", rot: "Zona", ordem: "zonas" },
    { id: "area", rot: "Área (m²)", ordem: "area_m2", n: true },
    { id: "ca", rot: "CA", ordem: "ca", n: true },
    { id: "atratividade", rot: "Atrat. ⓘ", ordem: "atratividade", n: true, titulo: "Atratividade (0–100) = Subaproveitamento (35) + Uso atual (25) + Formato genérico (25) + Nº de lotes (15). Desempate por VGV. Passe o mouse na nota para ver o detalhe." },
    { id: "vgv", rot: "VGV potencial", ordem: "vgv", n: true },
    { id: "pct_meta", rot: "% da meta", ordem: "pct_meta", n: true, titulo: "Quanto o VGV potencial representa da meta (100% = bate a meta)" },
    { id: "estacao", rot: "Estação · dist.", ordem: "dist_estacao_m" },
    { id: "alertas", rot: "Alertas", ordem: "uso_porte", titulo: "⚠ = bloqueio de uso e porte (motor antigo) · demais = restrições presentes" },
    { id: "computavel", rot: "Computável (m²)", ordem: "area_computavel_m2", n: true, opcional: true },
    { id: "unidades", rot: "Unid. (est.)", ordem: "unidades", n: true, opcional: true },
    { id: "uso", rot: "Uso", ordem: "uso", opcional: true },
    { id: "construido", rot: "% construído", ordem: "pct_construido", n: true, opcional: true },
    { id: "escondido_por", rot: "Escondido por", ordem: "escondido_por", auto: true }
  ];
  const CHAVE_COLUNAS = "raiox_colunas_candidatos";
  const RAIO_MIN = 100, RAIO_MAX = 5000;
  const ZOOM_MIN_TODOS = 15;
  const POR_PAGINA = 100;
  const umaCasa = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });

  function estiloCandidato(feature) {
    const p = (feature && feature.properties) || {};
    if (p.escondido_por) return { color: "#4b5553", weight: 1.5, dashArray: "4 3", fillColor: COR.escondido, fillOpacity: 0.45 };
    if (p.tipo === "dupla") return { color: "#0f5c31", weight: 2, fillColor: COR.dupla, fillOpacity: 0.5 };
    if (p.tipo === "trinca") return { color: "#7a5c00", weight: 2, fillColor: COR.trinca, fillOpacity: 0.5 };
    return { color: "#0d2f66", weight: 1.5, fillColor: COR.lote, fillOpacity: 0.55 };
  }

  function estiloTodos(feature) {
    const p = (feature && feature.properties) || {};
    if (p.escondido_por) return { color: "#4b5553", weight: 1, dashArray: "3 3", fillColor: COR.escondido, fillOpacity: 0.3 };
    if (p.bate_meta) return { color: COR.lote, weight: 2, fillColor: COR.lote, fillOpacity: 0.25 };
    return { color: "#e2e8f0", weight: 0.8, fillColor: "#ffffff", fillOpacity: 0.05 };
  }

  function iniciar(ctx) {
    const $ = ctx.$;
    let telaPronta = false;       // a etapa/fluxo só mexe na tela depois de tudo montado
    const btnVerLista = $("pr-ver-lista");
    const elMapa = $("pr-mapa");
    const botoesFerramenta = ctx.raiz.querySelectorAll(".ferr button[data-ferramenta]");
    const dicaTexto = $("pr-dica-texto");
    const raioControle = $("pr-raio-controle");
    const rangeRaio = $("pr-raio-range");
    const inputRaio = $("pr-raio");
    const raioKm2 = $("pr-raio-km2");
    const desenhoControle = $("pr-desenho-controle");
    const isoControle = $("pr-iso-controle");
    const isoModo = $("pr-iso-modo");
    const isoLimpar = $("pr-iso-limpar");
    const isoProspTempo = $("pr-iso-prospectar-tempo");
    const isoProspectar = $("pr-iso-prospectar");
    const isoInfo = $("pr-iso-info");
    const btnDesfazerPonto = $("pr-btn-desfazer-ponto");
    const btnLimparDesenho = $("pr-btn-limpar-desenho");
    const inputDesenhoNome = $("pr-desenho-nome");
    const btnFecharArea = $("pr-btn-fechar-area");
    const areaInfoEl = $("pr-area-info");
    const carregandoEl = $("pr-carregando");
    const carregandoTexto = $("pr-carregando-texto");
    const avisoTodos = $("pr-todos-aviso");
    // Passo 1
    const resArea = $("pr-res-area");
    const inputCentro = $("pr-busca");
    const centroOpcoes = $("pr-centro-opcoes");
    const btnEntorno = $("pr-btn-entorno");
    const caixaProntas = $("pr-prontas");
    const selRegioes = $("pr-regioes");
    const btnRegiao = $("pr-btn-regiao");
    const btnExcluirRegiao = $("pr-btn-excluir-regiao");
    const confirmaExcluir = $("pr-excluir-confirma");
    const textoExcluir = $("pr-excluir-texto");
    const inputArquivo = $("pr-arquivo-kmz");
    const btnKmz = $("pr-btn-kmz");
    // Passos 2 e 3 (premissas comuns, editadas aqui)
    const campo = {
      criterio: $("pr-p-criterio"), meta: $("pr-p-meta"), areaMin: $("pr-p-area-min"), preco: $("pr-p-preco"),
      areaMax: $("pr-p-area-max"), limite: $("pr-p-limite"), triagem: $("pr-p-triagem"),
      duplas: $("pr-p-duplas"), trincas: $("pr-p-trincas"), divisa: $("pr-p-divisa"),
      divisaValor: $("pr-p-divisa-valor"), cortes: $("pr-p-cortes"), erro: $("pr-p-erro")
    };
    const resMeta = $("pr-res-meta");
    const resFiltros = $("pr-res-filtros");
    const linhasCriterio = ctx.raiz.querySelectorAll("[data-criterio]");
    // Detalhe, resultados e painéis flutuantes
    const painelPassos = $("pr-painel-passos");
    const setaPassos = $("pr-seta-passos");
    const passoArea = $("pr-passo-area");
    const passoMeta = $("pr-passo-meta");
    const painelDetalhe = $("pr-painel-detalhe");
    const setaDetalhe = $("pr-seta-detalhe");
    const painelResultados = $("pr-painel-resultados");
    const setaResultados = $("pr-seta-resultados");
    const detalheEl = $("pr-detalhe");
    const contadores = ctx.raiz.querySelectorAll(".contadores .filtro[data-tipo]");
    const totalSegmento = ctx.raiz.querySelector(".contadores b[data-total]");
    const cartaoArea = $("pr-cartao-area");
    const caMeta = $("pr-ca-meta"), caComp = $("pr-ca-comp"), caEsc = $("pr-ca-esc");
    const dicaEl = $("pr-dica");
    const popColunas = $("pr-colunas-pop");
    const btnFiltrosN = $("pr-filtros-n");
    const selZona = $("pr-filtro-zona");
    const selUso = $("pr-filtro-uso");
    const chkVert = $("pr-filtro-vert");
    const chipOutros = $("pr-chip-outros");
    const chkVerTodas = $("pr-ver-todas");
    const rotuloVerTodas = $("pr-ver-todas-rotulo");
    const btnPagAnt = $("pr-pag-ant");
    const btnPagProx = $("pr-pag-prox");
    const pagInfo = $("pr-pag-info");
    const btnCsv = $("pr-btn-csv");
    const btnKmzEntorno = $("pr-btn-kmz-entorno");
    const msgEntorno = $("pr-entorno-msg");
    const corpoTabela = $("pr-tabela-corpo");
    const linhaCabecalho = $("pr-tabela-cabecalho");
    let cabecalhos = [];
    let colunasLigadas = new Set();
    try { colunasLigadas = new Set(JSON.parse(localStorage.getItem(CHAVE_COLUNAS) || "[]")); } catch (e) { colunasLigadas = new Set(); }

    const mapa = window.RaioX.criarMapa(ctx, "pr", ["agua", "melhoramento", "alta_tensao"]);

    // Nível de detalhe pelo zoom: de longe, cada candidato vira um ponto (um lote de 30 m some a olho nu);
    // de perto, o polígono do lote. Sem controle: troca sozinho quando o zoom passa de 14.
    const ZOOM_PONTOS = 14;
    function construirPontosCandidatos() {
      if (camadaPontos) mapa.map.removeLayer(camadaPontos);
      camadaPontos = null;
      if (!camadaCandidatos) return;
      const pts = [];
      camadaCandidatos.eachLayer((l) => {
        if (!l.getBounds) return;
        const c = l.getBounds().getCenter();
        const cor = (l.options && l.options.fillColor) || COR.lote;
        const m = L.circleMarker(c, { radius: 5, color: "#ffffff", weight: 1.2, fillColor: cor, fillOpacity: 1 });
        m.on("click", () => l.fire("click", { latlng: c }));
        pts.push(m);
      });
      camadaPontos = L.layerGroup(pts);
      ajustarNivelDeDetalhe();
    }
    function ajustarNivelDeDetalhe() {
      if (!camadaCandidatos) return;
      const longe = mapa.map.getZoom() < ZOOM_PONTOS;
      const noMapa = (g) => g && mapa.map.hasLayer(g);
      if (longe) {
        if (noMapa(camadaCandidatos)) mapa.map.removeLayer(camadaCandidatos);
        if (camadaPontos && !noMapa(camadaPontos)) camadaPontos.addTo(mapa.map);
      } else {
        if (noMapa(camadaPontos)) mapa.map.removeLayer(camadaPontos);
        if (!noMapa(camadaCandidatos)) camadaCandidatos.addTo(mapa.map);
      }
    }
    mapa.map.on("zoomend", ctx.proteger(ajustarNivelDeDetalhe));

    // Chips de camadas no topo do mapa: espelham as caixas do menu "Camadas" (um clique liga e desliga).
    const CHIPS_CAMADAS = [["zoneamento", "Zoneamento"], ["alta_tensao", "Alta tensão"], ["agua", "Água"], ["estacoes", "Estações"]];
    function montarChipsCamadas() {
      const caixa = $("pr-chips-camadas");
      caixa.replaceChildren();
      for (const [id, rotulo] of CHIPS_CAMADAS) {
        const cx = ctx.raiz.querySelector('#pr-camadas-ver input[data-layer-id="' + id + '"]');
        if (!cx) continue;
        const b = el("button", "chip-camada", rotulo);
        b.type = "button";
        b.setAttribute("aria-pressed", cx.checked ? "true" : "false");
        b.addEventListener("click", () => cx.click());
        cx.addEventListener("change", () => b.setAttribute("aria-pressed", cx.checked ? "true" : "false"));
        caixa.appendChild(b);
      }
    }

    function definirPainelRecolhido(painel, botao, recolher, setaAberto, setaFechado) {
      painel.classList.toggle("recolhido", Boolean(recolher));
      botao.textContent = recolher ? setaFechado : setaAberto;
      botao.setAttribute("aria-expanded", recolher ? "false" : "true");
    }
    setaPassos.addEventListener("click", () => definirPainelRecolhido(painelPassos, setaPassos, !painelPassos.classList.contains("recolhido"), "◀", "▶"));
    setaDetalhe.addEventListener("click", () => definirPainelRecolhido(painelDetalhe, setaDetalhe, !painelDetalhe.classList.contains("recolhido"), "▶", "◀"));
    setaResultados.addEventListener("click", () => definirPainelRecolhido(painelResultados, setaResultados, !painelResultados.classList.contains("recolhido"), "▼", "▲"));
    btnVerLista.addEventListener("click", ctx.proteger(() => window.RaioX.ativarAba("prospectar", "candidatos")));
    // Menos informação de uma vez: sem área calculada não há o que listar, então a tabela começa recolhida
    // e abre sozinha quando a área é calculada.
    definirPainelRecolhido(painelResultados, setaResultados, true, "▼", "▲");
    const gradeProspectar = ctx.raiz.querySelector(".grade-prospectar");
    gradeProspectar.dataset.vista = "mapa";
    gradeProspectar.dataset.etapa = "inicio";

    let ferramenta = "lote";
    let dados = null;             // última resposta do entorno
    let tabela = null;            // última página da tabela
    let selecionado = null;       // chave da linha selecionada
    let detalheAtual = null;      // último detalhe mostrado (para o estado "em foco")
    let calculando = false;
    let idAreaAtual = 0;          // muda a cada área nova (o ✓ de Candidatos zera)
    let contadorArea = 0, contadorTabela = 0, contadorTodos = 0, contadorDetalhe = 0;
    let camadaArea = null, camadaCandidatos = null, camadaTodos = null, camadaFoco = null, camadaPontos = null;
    let timerTodos = null;
    const camadasPorChave = new Map();
    let pontoMarcado = null, marcadorPonto = null, circuloPrevia = null;
    let vertices = [];
    let camadaDesenho = null;
    const consulta = { modo: "oportunidades", filtro: "todas", ordem: "vgv", decrescente: true, ver_todas: false, pagina: 1, por_pagina: POR_PAGINA, zona: null, uso: null, esconder_verticalizados: false };

    const msgE = (t, tipo) => mostrarMsg(msgEntorno, t, tipo);
    const limparMsgE = () => esconderMsg(msgEntorno);

    function premissasOuErro() {
      const p = window.RaioX.premissas.atuais();
      if (!p) throw new Error("as premissas ainda não foram lidas; aguarde a ponte com o Python");
      return p;
    }

    function carregando(texto) {
      carregandoTexto.textContent = texto || "";
      carregandoEl.classList.toggle("hidden", !texto);
    }

    function atualizarEtapa() {
      if (!telaPronta) return;
      const r = dados && dados.resumo ? dados.resumo : null;
      const n = r ? (r.lotes || 0) + (r.duplas || 0) + (r.trincas || 0) : 0;
      gradeProspectar.dataset.etapa = dados ? "area" : "inicio";
      cartaoArea.classList.toggle("hidden", !dados || gradeProspectar.dataset.vista === "candidatos");
      btnVerLista.textContent = "Ver lista (" + fmt.inteiro.format(n) + ") →";
      if (r) {
        caMeta.textContent = fmt.inteiro.format(r.lotes || 0);
        caComp.textContent = fmt.inteiro.format((r.duplas || 0) + (r.trincas || 0));
        caEsc.textContent = fmt.inteiro.format(r.escondidos || 0);
      }
      window.RaioX.definirFluxo(Boolean(dados), n, idAreaAtual);
    }

    function atualizarBotoes() {
      atualizarEtapa();
      const f = focoComum.atual();
      btnEntorno.disabled = calculando || !f;
      for (const b of [...caixaProntas.querySelectorAll("button"), btnKmz]) b.disabled = calculando;
      btnRegiao.disabled = calculando || !selRegioes.value;
      btnExcluirRegiao.disabled = calculando || !selRegioes.value;
      btnCsv.disabled = calculando || !dados;
      btnKmzEntorno.disabled = calculando || !dados;
      btnFecharArea.disabled = calculando || vertices.length < 3;
      btnDesfazerPonto.disabled = calculando || !vertices.length;
      btnLimparDesenho.disabled = calculando || !vertices.length;
      isoProspectar.disabled = calculando || !isoProspTempo.value;
    }

    // --- Ferramentas do mapa (clicar e ir) ---
    function escolherFerramenta(f) {
      ferramenta = f;
      botoesFerramenta.forEach((b) => b.setAttribute("aria-pressed", b.dataset.ferramenta === f ? "true" : "false"));
      elMapa.classList.remove("ferr-lote", "ferr-raio", "ferr-isocrona", "ferr-desenho");
      elMapa.classList.add("ferr-" + f);
      if (f === "desenho") mapa.map.doubleClickZoom.disable(); else mapa.map.doubleClickZoom.enable();
      if (f === "isocrona") carregarEstadoIso();
      atualizarDica();
    }
    botoesFerramenta.forEach((b) => b.addEventListener("click", ctx.proteger(() => escolherFerramenta(b.dataset.ferramenta))));

    function aoTeclar(e) {
      if (!ctx.ativa() || e.ctrlKey || e.altKey || e.metaKey) return;
      const alvo = e.target;
      if (alvo && alvo.closest && alvo.closest("input, select, textarea, [contenteditable]")) return;
      const f = TECLAS[String(e.key).toLowerCase()];
      if (!f) return;
      e.preventDefault();
      escolherFerramenta(f);
    }
    document.addEventListener("keydown", ctx.proteger(aoTeclar));

    function areaCircular() {
      return Boolean(dados) && (dados.area.tipo === "circulo" || dados.area.tipo === "ponto");
    }

    function atualizarDica() {
      dicaTexto.textContent = DICAS[ferramenta];
      dicaEl.classList.toggle("hidden", ferramenta === "lote" && Boolean(dados));
      raioControle.classList.toggle("hidden", !(ferramenta === "raio" || (ferramenta === "lote" && areaCircular())));
      desenhoControle.classList.toggle("hidden", ferramenta !== "desenho");
      isoControle.classList.toggle("hidden", ferramenta !== "isocrona");
      if (ferramenta === "desenho") {
        dicaTexto.textContent = vertices.length
          ? vertices.length + " ponto(s). " + (vertices.length >= 3 ? "Duplo clique ou “Fechar e calcular” termina." : "Faltam " + (3 - vertices.length) + " para fechar.")
          : DICAS.desenho;
      }
      atualizarBotoes();
    }

    // --- Raio (círculo em volta do foco ou do ponto marcado) ---
    function escreverRaio(v) {
      inputRaio.value = fmt.inteiro.format(v);
      rangeRaio.value = String(Math.min(RAIO_MAX, Math.max(RAIO_MIN, v)));
      raioKm2.textContent = "m · " + fmt.km2.format(Math.PI * (v / 1000) ** 2) + " km²";
    }

    function raioDigitado() {
      const v = parsearNumeroDigitado(inputRaio.value);
      if (v === null || Number.isNaN(v) || v < RAIO_MIN || v > RAIO_MAX) {
        throw new Error("o raio precisa ficar entre 100 e 5.000 m (ex.: 1.500)");
      }
      return v;
    }

    function centroDaPrevia() {
      if (pontoMarcado && (ferramenta === "raio" || (dados && dados.area.tipo === "ponto"))) return pontoMarcado;
      const f = focoComum.atual();
      return f && dados && dados.area.tipo === "circulo" ? L.latLng(f.ponto[0], f.ponto[1]) : null;
    }

    function atualizarPrevia(raio) {
      const c = centroDaPrevia();
      if (!c) { if (circuloPrevia) { mapa.map.removeLayer(circuloPrevia); circuloPrevia = null; } return; }
      if (!circuloPrevia) {
        circuloPrevia = L.circle(c, { radius: raio, color: COR.foco, weight: 2, dashArray: "8 5", fillColor: COR.foco, fillOpacity: 0.05, interactive: false }).addTo(mapa.map);
      } else {
        circuloPrevia.setLatLng(c);
        circuloPrevia.setRadius(raio);
      }
    }

    async function aplicarRaio() {
      let raio;
      try { raio = raioDigitado(); } catch (e) { msgE("Raio inválido: " + window.RaioX.mensagemDeErro(e) + ".", "erro"); return; }
      escreverRaio(raio);
      atualizarPrevia(raio);
      const p = premissasOuErro();
      if (p.raio_entorno_m !== raio) await window.RaioX.premissas.alterar({ raio_entorno_m: raio }, false);
      if (dados && dados.area.tipo === "circulo") await calcularCirculoFoco();
      else if (pontoMarcado && (ferramenta === "raio" || (dados && dados.area.tipo === "ponto"))) await calcularPonto();
    }

    rangeRaio.addEventListener("input", ctx.proteger(() => {
      const v = Number(rangeRaio.value);
      inputRaio.value = fmt.inteiro.format(v);
      raioKm2.textContent = "m · " + fmt.km2.format(Math.PI * (v / 1000) ** 2) + " km²";
      atualizarPrevia(v);
    }));
    rangeRaio.addEventListener("change", ctx.proteger(aplicarRaio));
    inputRaio.addEventListener("change", ctx.proteger(aplicarRaio));
    inputRaio.addEventListener("keydown", ctx.proteger((e) => { if (e.key === "Enter") { e.preventDefault(); return aplicarRaio(); } return undefined; }));

    // --- Clique no mapa ---
    function aoClicarMapa(latlng) {
      if (calculando) return undefined;
      if (ferramenta === "raio") { marcarPonto(latlng); return calcularPonto(); }
      if (ferramenta === "isocrona") { marcarOrigemIso(latlng); return mostrarIsocronas(); }
      if (ferramenta === "desenho") { adicionarVertice(latlng); return undefined; }
      return escolherNoPonto(latlng);
    }
    mapa.map.on("click", ctx.proteger((e) => aoClicarMapa(e.latlng)));
    mapa.map.on("dblclick", ctx.proteger((e) => {
      if (ferramenta !== "desenho") return undefined;
      L.DomEvent.stop(e);
      return fecharArea();
    }));

    // Ferramenta L: o lote do cadastro sob o clique vai para o foco (e abre o detalhe, se estiver na área).
    async function escolherNoPonto(latlng) {
      const res = await chamar("prospectar_lote_no_ponto", latlng.lng, latlng.lat);
      if (!res.ok) { detalheEl.replaceChildren(el("p", "msg erro", res.erro)); return; }
      if (res.tipo === "Nenhum") {
        detalheEl.replaceChildren(el("p", "vazio-painel", "Nenhum lote do cadastro neste ponto (rua, praça ou fora da base). Clique dentro de um lote."));
        return;
      }
      if (res.tipo === "Candidatos") {
        detalheEl.replaceChildren(listaOpcoes(ctx, fmt.inteiro.format(res.opcoes.length) + " lotes neste ponto (condomínio no mesmo lote fiscal). Escolha um:",
          res.opcoes, (op) => escolherLote(op.cd_identificador, res.chaves[op.cd_identificador])));
        return;
      }
      if (res.tipo !== "Lote") throw new Error("tipo de resposta desconhecido: " + res.tipo);
      await escolherLote(res.lote.cd_identificador, res.chave);
    }

    async function escolherLote(cd, chave) {
      if (chave) { await selecionar(chave, true); return; }
      detalheAtual = null;
      const f = await focoComum.definir([cd], "prospectar");
      selecionado = null;
      marcarLinhas();
      mostrarCartaoFoco(f, dados ? "Este lote fica fora da área calculada." : "Escolha a área de busca para ver as oportunidades em volta.");
    }

    // --- Marcar raio (círculo em volta de um ponto) ---
    function marcarPonto(latlng) {
      pontoMarcado = L.latLng(latlng.lat, latlng.lng);
      if (!marcadorPonto) {
        marcadorPonto = L.marker(pontoMarcado, { draggable: true, title: "Centro do círculo (arraste para mudar)" }).addTo(mapa.map);
        marcadorPonto.on("drag", () => { pontoMarcado = marcadorPonto.getLatLng(); atualizarPrevia(raioSeguro()); });
        marcadorPonto.on("dragend", ctx.proteger(() => { pontoMarcado = marcadorPonto.getLatLng(); return calcularPonto(); }));
      } else {
        marcadorPonto.setLatLng(pontoMarcado);
      }
      atualizarPrevia(raioSeguro());
    }

    function raioSeguro() {
      try { return raioDigitado(); } catch (e) { return Number(rangeRaio.value); }
    }

    function limparPonto() {
      for (const c of [marcadorPonto, circuloPrevia]) if (c) mapa.map.removeLayer(c);
      marcadorPonto = circuloPrevia = null;
      pontoMarcado = null;
    }

    async function calcularPonto() {
      if (!pontoMarcado) { msgE("Clique no mapa para marcar o centro do círculo.", "erro"); return; }
      let raio;
      try { raio = raioDigitado(); } catch (e) { msgE("Raio inválido: " + window.RaioX.mensagemDeErro(e) + ".", "erro"); return; }
      await executarArea("Calculando o círculo de " + fmt.inteiro.format(raio) + " m do ponto marcado…", "prospectar_ponto",
        [pontoMarcado.lng, pontoMarcado.lat, raio, premissasOuErro()]);
    }

    // --- Isócrona (offline): até onde se chega a partir de um ponto em 15, 30 e 60 min ---
    const COR_ISO = { 15: "#facc15", 30: "#fb923c", 60: "#ef4444" };
    const AREA_MAX_ISO_KM2 = Math.PI * (RAIO_MAX / 1000) ** 2; // mesmo teto do raio (cerca de 78 km²)
    let origemIso = null, marcadorIso = null, camadaIso = null, geoIso = null, contadorIso = 0;
    mapa.map.createPane("isocronas").style.zIndex = 405;
    const rotuloMin = (m) => (m === 60 ? "1 h" : m + " min");
    const isoTempos = () => Array.from(ctx.raiz.querySelectorAll(".pr-iso-min")).filter((c) => c.checked).map((c) => Number(c.value));

    function marcarOrigemIso(latlng) {
      origemIso = L.latLng(latlng.lat, latlng.lng);
      if (!marcadorIso) {
        marcadorIso = L.marker(origemIso, { draggable: true, title: "Origem da isócrona (arraste para mudar)" }).addTo(mapa.map);
        marcadorIso.on("dragend", ctx.proteger(() => { origemIso = marcadorIso.getLatLng(); return mostrarIsocronas(); }));
      } else {
        marcadorIso.setLatLng(origemIso);
      }
    }

    function limparIsocronas() {
      contadorIso++;
      for (const c of [camadaIso, marcadorIso]) if (c) mapa.map.removeLayer(c);
      camadaIso = marcadorIso = null;
      origemIso = null;
      geoIso = null;
      isoInfo.textContent = "";
      isoLimpar.disabled = true;
      isoProspectar.disabled = true;
      isoProspTempo.replaceChildren();
    }
    isoLimpar.addEventListener("click", ctx.proteger(limparIsocronas));

    async function mostrarIsocronas() {
      const tempos = isoTempos();
      if (!isoModo.options.length && !(await carregarEstadoIso())) return;
      if (!origemIso) { isoInfo.textContent = "Clique no mapa para marcar a origem."; return; }
      if (!tempos.length) { isoInfo.textContent = "Marque pelo menos um tempo."; return; }
      const meu = ++contadorIso;
      isoInfo.textContent = "Calculando…";
      const res = await chamar("isocronas_gerar", origemIso.lng, origemIso.lat, isoModo.value, tempos);
      if (meu !== contadorIso) return;
      if (!res.ok) { isoInfo.textContent = res.erro; return; }
      if (camadaIso) mapa.map.removeLayer(camadaIso);
      geoIso = res.geojson;
      camadaIso = L.geoJSON(geoIso, {
        pane: "isocronas", interactive: false,
        style: (f) => { const cor = COR_ISO[f.properties.minutos] || "#38bdf8"; return { color: cor, weight: 2, opacity: 0.95, fillColor: cor, fillOpacity: 0.16 }; }
      }).addTo(mapa.map);
      mapa.map.fitBounds(camadaIso.getBounds(), { padding: [40, 40], animate: false });
      isoLimpar.disabled = false;
      // Prospectar só cabe em áreas pequenas (o mesmo teto do raio): o resto só se olha.
      const pequenas = geoIso.features.filter((f) => f.properties.area_km2 <= AREA_MAX_ISO_KM2).map((f) => f.properties.minutos).sort((a, b) => a - b);
      isoProspTempo.replaceChildren();
      for (const m of pequenas) isoProspTempo.appendChild(new Option(rotuloMin(m), String(m)));
      if (pequenas.length) isoProspTempo.value = String(pequenas[pequenas.length - 1]);
      isoProspectar.disabled = !pequenas.length || calculando;
      const nome = isoModo.options[isoModo.selectedIndex].textContent.toLowerCase();
      isoInfo.textContent = geoIso.features.slice().reverse().map((f) => rotuloMin(f.properties.minutos) + ": " + fmt.km2.format(f.properties.area_km2) + " km²").join(" · ") + " · " + nome + " · sem trânsito real" +
        (pequenas.length ? "" : " · grande demais para prospectar (máx. " + fmt.inteiro.format(AREA_MAX_ISO_KM2) + " km²)");
    }

    for (const c of ctx.raiz.querySelectorAll(".pr-iso-min")) c.addEventListener("change", ctx.proteger(() => (origemIso ? mostrarIsocronas() : undefined)));
    isoModo.addEventListener("change", ctx.proteger(() => (origemIso ? mostrarIsocronas() : undefined)));

    // Usa a isócrona escolhida como a área de busca (mesmo caminho da área desenhada).
    isoProspectar.addEventListener("click", ctx.proteger(async () => {
      const m = Number(isoProspTempo.value);
      const f = geoIso && geoIso.features.find((x) => x.properties.minutos === m);
      if (!f) return;
      const g = f.geometry;
      const aneis = g.type === "Polygon" ? [g.coordinates[0]] : g.coordinates.map((p) => p[0]);
      const maior = aneis.reduce((a, b) => (b.length > a.length ? b : a));
      const vert = maior.slice(0, -1); // o último ponto repete o primeiro
      await executarArea("Calculando a isócrona de " + rotuloMin(m) + "…", "prospectar_desenho", [vert, null, premissasOuErro()]);
    }));

    // Os modos e o aviso do mapa de ruas vêm do Python: carrega quando a ferramenta é escolhida
    // (a ponte pode ainda não estar pronta na abertura da aba).
    async function carregarEstadoIso() {
      const r = await chamar("isocronas_estado");
      if (!r.ok) { isoInfo.textContent = r.erro; return null; }
      if (!isoModo.options.length) {
        for (const m of r.modos) isoModo.appendChild(new Option(m.rotulo, m.id));
        isoModo.value = "a_pe"; // o mais útil para o entorno de um terreno
      }
      if (!r.pronta) isoInfo.textContent = "Falta baixar o mapa de ruas (Configurações > Isócronas, uma vez só).";
      else if (isoInfo.textContent.startsWith("Falta baixar")) isoInfo.textContent = "";
      return r;
    }

    // --- Desenhar área ---
    function desenharRascunho() {
      if (camadaDesenho) mapa.map.removeLayer(camadaDesenho);
      camadaDesenho = null;
      if (vertices.length) {
        camadaDesenho = L.layerGroup([
          L.polyline(vertices.concat(vertices.length > 2 ? [vertices[0]] : []), { color: COR.foco, weight: 2, dashArray: "5 4", interactive: false }),
          ...vertices.map((v) => L.circleMarker(v, { radius: 4, color: "#ffffff", weight: 2, fillColor: COR.foco, fillOpacity: 1, interactive: false }))
        ]).addTo(mapa.map);
      }
      atualizarDica();
    }

    function adicionarVertice(latlng) {
      const ultimo = vertices[vertices.length - 1];
      // O duplo clique também dispara dois cliques no mesmo lugar: não repete o ponto.
      if (ultimo && ultimo.distanceTo(latlng) < 0.5) return;
      vertices.push(L.latLng(latlng.lat, latlng.lng));
      desenharRascunho();
    }

    function limparDesenho() {
      vertices = [];
      desenharRascunho();
    }

    async function fecharArea() {
      if (vertices.length < 3) { msgE("Desenhe pelo menos 3 pontos para fechar a área.", "erro"); return; }
      const nome = inputDesenhoNome.value.trim() || null;
      await executarArea("Calculando a área desenhada…", "prospectar_desenho", [vertices.map((v) => [v.lng, v.lat]), nome, premissasOuErro()]);
      if (dados && dados.area.tipo === "desenho") {
        limparDesenho();
        inputDesenhoNome.value = "";
        escolherFerramenta("lote");
        if (nome) await atualizarRegioes();
      }
    }

    btnFecharArea.addEventListener("click", ctx.proteger(fecharArea));
    btnDesfazerPonto.addEventListener("click", ctx.proteger(() => { vertices.pop(); desenharRascunho(); }));
    btnLimparDesenho.addEventListener("click", ctx.proteger(limparDesenho));

    // --- Passos 2 e 3: meta, preço, triagem e composições ---
    function montarTriagem(opcoes) {
      campo.triagem.replaceChildren();
      for (const op of opcoes) {
        const label = el("label", "chk");
        const chk = el("input");
        chk.type = "checkbox";
        chk.dataset.triagem = op.id;
        chk.dataset.rotulo = op.rotulo.toLowerCase();
        chk.addEventListener("change", ctx.proteger(aoMudarMeta));
        label.appendChild(chk);
        label.appendChild(el("span", null, "Esconder " + op.rotulo.toLowerCase()));
        campo.triagem.appendChild(label);
      }
    }

    function resumoMeta(p) {
      const preco = p.preco_m2 != null ? fmt.moeda.format(p.preco_m2) + "/m²" : (p.ticket_unidade != null ? "pelo ticket" : "sem preço");
      return (p.criterio_meta === "area" ? "área ≥ " + fmt.inteiro.format(p.area_minima_m2) + " m²" : "VGV ≥ " + fmt.moeda.format(p.meta_vgv)) + " · " + preco;
    }

    function resumoFiltros(p) {
      const escondem = Array.from(campo.triagem.querySelectorAll("input[data-triagem]")).filter((c) => p.triagem_esconde.includes(c.dataset.triagem)).map((c) => c.dataset.rotulo.split(" ")[0]);
      const comp = [p.mostrar_duplas ? "duplas" : null, p.mostrar_trincas ? "trincas" : null].filter(Boolean).join(" e ") || "sem composições";
      return fmt.inteiro.format(p.limite_esconder_pct) + "% · " + (escondem.length ? escondem.join(", ") : "não esconde") + " · " + comp;
    }

    function sincronizarMeta() {
      const p = window.RaioX.premissas.atuais();
      if (!p) return;
      campo.criterio.value = p.criterio_meta;
      linhasCriterio.forEach((l) => l.classList.toggle("hidden", l.dataset.criterio !== p.criterio_meta));
      campo.meta.value = fmt.decimal.format(p.meta_vgv / 1e6);
      campo.areaMin.value = fmt.inteiro.format(p.area_minima_m2);
      campo.preco.value = p.preco_m2 != null ? fmt.inteiro.format(p.preco_m2) : "";
      campo.areaMax.value = fmt.inteiro.format(p.area_max_lote_m2);
      campo.limite.value = fmt.inteiro.format(p.limite_esconder_pct);
      campo.triagem.querySelectorAll("input[data-triagem]").forEach((c) => { c.checked = p.triagem_esconde.includes(c.dataset.triagem); });
      campo.duplas.checked = Boolean(p.mostrar_duplas);
      campo.trincas.checked = Boolean(p.mostrar_trincas);
      campo.divisa.value = String(p.divisa_min_m);
      campo.divisaValor.textContent = fmt.inteiro.format(p.divisa_min_m);
      resMeta.textContent = resumoMeta(p);
      resFiltros.textContent = resumoFiltros(p);
    }

    function lerMeta() {
      const erros = [];
      const numero = (input, rotulo, opcional) => {
        const v = parsearNumeroDigitado(input.value);
        if (opcional && v === null) return null;
        if (v === null || Number.isNaN(v) || v <= 0) { erros.push(rotulo + " precisa ser um número maior que zero"); input.classList.add("campo-com-erro"); return null; }
        input.classList.remove("campo-com-erro");
        return v;
      };
      const meta = numero(campo.meta, "A meta de VGV");
      const areaMin = numero(campo.areaMin, "A área mínima");
      const preco = numero(campo.preco, "O preço por m²", true);
      const areaMax = numero(campo.areaMax, "A área máxima");
      const limite = numero(campo.limite, "O limite da triagem");
      if (erros.length) {
        campo.erro.textContent = erros.join("; ") + ".";
        campo.erro.classList.remove("hidden");
        return null;
      }
      campo.erro.classList.add("hidden");
      return {
        criterio_meta: campo.criterio.value,
        meta_vgv: meta * 1e6,
        area_minima_m2: areaMin,
        preco_m2: preco,
        area_max_lote_m2: areaMax,
        limite_esconder_pct: limite,
        triagem_esconde: Array.from(campo.triagem.querySelectorAll("input[data-triagem]")).filter((c) => c.checked).map((c) => c.dataset.triagem),
        mostrar_duplas: campo.duplas.checked,
        mostrar_trincas: campo.trincas.checked,
        divisa_min_m: Number(campo.divisa.value)
      };
    }

    async function aoMudarMeta() {
      const parcial = lerMeta();
      if (parcial) await window.RaioX.premissas.alterar(parcial, true);
    }

    campo.criterio.addEventListener("change", ctx.proteger(aoMudarMeta));
    for (const c of [campo.meta, campo.areaMin, campo.preco, campo.areaMax, campo.limite]) {
      c.addEventListener("change", ctx.proteger(aoMudarMeta));
      c.addEventListener("keydown", ctx.proteger((e) => { if (e.key === "Enter") { e.preventDefault(); return aoMudarMeta(); } return undefined; }));
    }
    for (const c of [campo.duplas, campo.trincas]) c.addEventListener("change", ctx.proteger(aoMudarMeta));
    campo.divisa.addEventListener("input", () => { campo.divisaValor.textContent = fmt.inteiro.format(Number(campo.divisa.value)); });
    campo.divisa.addEventListener("change", ctx.proteger(aoMudarMeta));

    // --- Terreno em foco no mapa ---
    function desenharFoco(f) {
      if (camadaFoco) mapa.map.removeLayer(camadaFoco);
      camadaFoco = null;
      if (!f) return;
      camadaFoco = L.geoJSON(f.geojson, {
        pane: "foco", renderer: mapa.rendFoco, interactive: false,
        style: { color: COR.foco, weight: 3, opacity: 1, fillColor: COR.foco, fillOpacity: 0.12 }
      }).addTo(mapa.map);
    }

    function enquadrarFoco(f) {
      const b = L.geoJSON(f.geojson).getBounds();
      if (b.isValid()) mapa.map.fitBounds(b, { padding: [60, 60], maxZoom: 17 });
    }

    // --- Passo 1: círculo em volta do foco, áreas prontas, regiões e KMZ ---
    async function calcularCirculoFoco() {
      const f = focoComum.atual();
      if (!f) { msgE("Escolha um lote (clique nele no mapa ou busque o SQL no passo 1).", "erro"); return; }
      let raio;
      try { raio = raioDigitado(); } catch (e) { msgE("Raio inválido: " + window.RaioX.mensagemDeErro(e) + ".", "erro"); return; }
      limparPonto();
      const centro = await chamar("prospectar_escolher_centro", f.ids[0]);
      if (!centro.ok) { msgE(centro.erro, "erro"); return; }
      if (centro.tipo !== "Centro") { msgE(centro.resultado.motivo || "Terreno escolhido não encontrado na base.", "erro"); return; }
      await executarArea("Calculando o círculo de " + fmt.inteiro.format(raio) + " m em volta de " + f.sql + "…", "prospectar_entorno", [raio, premissasOuErro()]);
    }

    async function buscarCentro(texto) {
      centroOpcoes.replaceChildren(carregandoLinha("Procurando o lote…"));
      const res = await chamar("prospectar_buscar_centro", texto);
      centroOpcoes.replaceChildren();
      if (!res.ok) { centroOpcoes.appendChild(el("p", "msg erro", res.erro)); return; }
      if (res.tipo === "Centro") {
        for (const a of res.avisos || []) centroOpcoes.appendChild(el("p", "nota", a));
        await focarECalcular(res.lote.cd_identificador);
      } else if (res.tipo === "Candidatos") {
        centroOpcoes.appendChild(listaOpcoes(ctx, fmt.inteiro.format(res.resultado.opcoes.length) + " opções para “" + res.resultado.texto + "”. Qual é o lote?",
          res.resultado.opcoes, (op) => { centroOpcoes.replaceChildren(); return focarECalcular(op.cd_identificador); }));
      } else if (res.tipo === "NaoEncontrado") {
        centroOpcoes.appendChild(el("p", "msg erro", "Não encontrado: " + res.resultado.motivo + " Isso não prova que o lote não exista: confira a grafia ou tente pelo SQL."));
      } else {
        throw new Error("tipo de resposta desconhecido: " + res.tipo);
      }
    }

    async function focarECalcular(cd) {
      const f = await focoComum.definir([cd], "prospectar");
      enquadrarFoco(f);
      await calcularCirculoFoco();
    }

    // Áreas prontas: só as que existem nos dados locais deste PC (data/regioes); no colega não aparece nada.
    async function areaPronta(nome) {
      limparPonto();
      await executarArea("Calculando a área pronta “" + nome + "”… pode levar uns 15 s", "prospectar_regiao_pronta", [nome, premissasOuErro()]);
    }

    async function atualizarProntas() {
      const res = await chamar("prospectar_listar_prontas");
      const nomes = (res.ok && res.prontas) || [];
      caixaProntas.replaceChildren(...nomes.map((nome) => {
        const b = el("button", "bt", "Área pronta: " + nome);
        b.type = "button";
        b.addEventListener("click", ctx.proteger(() => areaPronta(nome)));
        return b;
      }));
      caixaProntas.hidden = !nomes.length;
    }

    async function atualizarRegioes() {
      const res = await chamar("prospectar_listar_regioes");
      if (!res.ok) { msgE(res.erro, "erro"); return; }
      const atual = selRegioes.value;
      selRegioes.replaceChildren();
      const vazio = el("option", null, res.regioes.length ? "Escolher…" : "— nenhuma salva —");
      vazio.value = "";
      selRegioes.appendChild(vazio);
      for (const r of res.regioes) {
        const o = el("option", null, r.nome + " (" + fmt.km2.format(r.area_km2) + " km²)");
        o.value = r.id;
        selRegioes.appendChild(o);
      }
      selRegioes.value = res.regioes.some((r) => r.id === atual) ? atual : "";
      confirmaExcluir.classList.add("hidden");
      atualizarBotoes();
    }
    selRegioes.addEventListener("change", ctx.proteger(() => { confirmaExcluir.classList.add("hidden"); atualizarBotoes(); }));

    function nomeRegiao() { return selRegioes.options[selRegioes.selectedIndex].textContent; }
    btnRegiao.addEventListener("click", ctx.proteger(() => {
      limparPonto();
      return executarArea("Calculando a região " + nomeRegiao() + "…", "prospectar_abrir_regiao", [selRegioes.value, premissasOuErro()]);
    }));
    btnExcluirRegiao.addEventListener("click", ctx.proteger(() => {
      textoExcluir.textContent = "Excluir a região salva " + nomeRegiao() + "? O KMZ original não é apagado.";
      confirmaExcluir.classList.remove("hidden");
    }));
    $("pr-btn-excluir-nao").addEventListener("click", () => confirmaExcluir.classList.add("hidden"));
    $("pr-btn-excluir-sim").addEventListener("click", ctx.proteger(async () => {
      const res = await chamar("prospectar_excluir_regiao", selRegioes.value);
      if (!res.ok) { msgE(res.erro, "erro"); return; }
      await atualizarRegioes();
    }));

    async function carregarArquivo(arquivo) {
      if (!arquivo || !/\.(kmz|kml)$/i.test(arquivo.name)) { msgE("Solte um arquivo .kmz ou .kml válido.", "erro"); return; }
      const b64 = await window.RaioX.lerArquivoBase64(arquivo);
      limparPonto();
      await executarArea("Carregando " + arquivo.name + "… (região grande pode levar mais de um minuto)", "prospectar_carregar_kmz", [arquivo.name, b64, premissasOuErro()]);
      if (dados && dados.area.tipo === "kmz") await atualizarRegioes();
    }
    btnKmz.addEventListener("click", () => inputArquivo.click());
    inputArquivo.addEventListener("change", ctx.proteger(async (e) => {
      const arq = e.target.files && e.target.files[0];
      inputArquivo.value = "";
      if (arq) await carregarArquivo(arq);
    }));

    inputCentro.addEventListener("keydown", ctx.proteger((e) => {
      if (e.key !== "Enter") return undefined;
      e.preventDefault();
      const texto = inputCentro.value.trim();
      return texto ? buscarCentro(texto) : undefined;
    }));
    btnEntorno.addEventListener("click", ctx.proteger(calcularCirculoFoco));

    // --- Cálculo das áreas ---
    async function executarArea(texto, metodo, args) {
      const meu = ++contadorArea;
      calculando = true;
      atualizarBotoes();
      carregando(texto);
      limparMsgE();
      try {
        const res = await chamar(metodo, ...args);
        if (meu !== contadorArea) return;
        await processarEntorno(res);
      } finally {
        if (meu === contadorArea) {
          calculando = false;
          carregando(null);
          atualizarBotoes();
        }
      }
    }

    function limparEntorno() {
      definirPainelRecolhido(painelResultados, setaResultados, true, "▼", "▲");
      dados = null;
      tabela = null;
      selecionado = null;
      camadasPorChave.clear();
      for (const c of [camadaArea, camadaCandidatos, camadaTodos, camadaPontos]) if (c) mapa.map.removeLayer(c);
      camadaArea = camadaCandidatos = camadaTodos = camadaPontos = null;
      avisoTodos.classList.add("hidden");
      areaInfoEl.textContent = "";
      resArea.textContent = "nenhuma";
      campo.cortes.textContent = "";
      for (const c of contadores) c.querySelector("b").textContent = "0";
      areaInfoEl.title = "";
      corpoTabela.replaceChildren(linhaVazia("Escolha a área de busca: clique no mapa com uma ferramenta ou use o passo 1."));
      pagInfo.textContent = "";
      atualizarBotoes();
      atualizarDica();
    }

    function rotuloCurtoArea(a) {
      const tipos = { circulo: "círculo · " + fmt.inteiro.format(a.raio_m) + " m", ponto: "ponto · " + fmt.inteiro.format(a.raio_m) + " m", faixa: "faixa", kmz: "região", desenho: "desenho" };
      return (tipos[a.tipo] || a.tipo) + " · " + fmt.km2.format(a.area_km2) + " km²";
    }

    async function processarEntorno(res) {
      if (!res.ok) {
        limparEntorno();
        msgE(res.erro, "erro");
        return;
      }
      if (res.tipo === "Vazio") return;
      if (res.tipo !== "Entorno") throw new Error("tipo de resposta desconhecido: " + res.tipo);
      const enquadrar = !dados || JSON.stringify(dados.area) !== JSON.stringify(res.area);
      const chaveAnterior = selecionado;
      limparEntorno();
      dados = res;

      const a = res.area;
      areaInfoEl.replaceChildren(el("div", "ca-nome", a.rotulo), el("div", "ca-medidas", fmt.km2.format(a.area_km2) + " km² · " + fmt.inteiro.format(a.n_lotes) + " lotes"));
      areaInfoEl.title = a.rotulo + " · calculado em " + umaCasa.format(res.tempo_s) + " s";
      if (enquadrar) idAreaAtual += 1;
      resArea.textContent = rotuloCurtoArea(a);
      campo.cortes.textContent = res.cortes_meta || "";
      for (const c of contadores) { const b = c.querySelector("b[data-n]"); if (b) b.textContent = fmt.inteiro.format(res.resumo[b.dataset.n]); }
      totalSegmento.textContent = fmt.inteiro.format((res.resumo.lotes || 0) + (res.resumo.duplas || 0) + (res.resumo.trincas || 0) + (res.resumo.escondidos || 0));
      if ((res.avisos || []).length) msgE(res.avisos.join(" · "), "aviso");
      if (a.raio_m != null) escreverRaio(a.raio_m);
      atualizarDica();
      atualizarPrevia(a.raio_m != null ? a.raio_m : raioSeguro());
      if (circuloPrevia && a.tipo !== "ponto") { mapa.map.removeLayer(circuloPrevia); circuloPrevia = null; }

      camadaArea = L.geoJSON(res.area_geojson, {
        pane: "camadas", interactive: false,
        style: { color: COR.foco, weight: 2.5, dashArray: "8 5", fillColor: COR.foco, fillOpacity: 0.05 }
      }).addTo(mapa.map);
      camadaCandidatos = L.geoJSON(res.geojson, {
        style: estiloCandidato,
        onEachFeature: (f, layer) => {
          const p = f.properties || {};
          camadasPorChave.set(p.chave, layer);
          const idTxt = (ROTULO_TIPO[p.tipo] || p.tipo || "Lote") + (Array.isArray(p.ids) && p.ids.length ? " " + p.ids.join("+") : "");
          const zonaTxt = Array.isArray(p.zonas) && p.zonas.length ? p.zonas.join("/") : "—";
          const vgvTxt = p.vgv != null ? "R$ " + umaCasa.format(p.vgv / 1e6) + " mi" : "—";
          layer.bindTooltip(idTxt + " · " + fmt.inteiro.format(p.area_m2 || 0) + " m² · " + zonaTxt + " · " + vgvTxt, { sticky: true, className: "tooltip-min" });
          layer.on("click", ctx.proteger((e) => {
            L.DomEvent.stopPropagation(e);
            if (ferramenta !== "lote") return aoClicarMapa(e.latlng);
            return selecionar(p.chave, true);
          }));
        }
      }).addTo(mapa.map);
      construirPontosCandidatos();
      // Suprime automaticamente os passos 1 e 2 e recolhe o painel após calcular a área para liberar espaço visual
      passoArea.open = false;
      passoMeta.open = false;
      definirPainelRecolhido(painelPassos, setaPassos, true, "◀", "▶");
      definirPainelRecolhido(painelResultados, setaResultados, false, "▼", "▲");
      if (ferramenta === "raio") escolherFerramenta("lote");
      if (enquadrar) await enquadrarVista();
      consulta.pagina = 1;
      await pedirTabela();
      agendarTodos();
      // O detalhe acompanha: a linha que estava aberta, ou o lote em foco se ele estiver na área.
      const f = focoComum.atual();
      // (a chave de dupla/trinca é a posição na lista e muda a cada cálculo: só a de lote é reaproveitada)
      const chave = chaveAnterior && chaveAnterior.startsWith("l") ? chaveAnterior
        : (f && f.tipo === "lote" ? "l" + f.ids[0] : null);
      if (chave) await selecionar(chave, true, true);
      else if (f) mostrarCartaoFoco(f, "O terreno escolhido é uma composição: escolha a linha dela na tabela.");
      else detalheEl.replaceChildren(el("p", "vazio-painel", "Clique num lote no mapa (L) ou numa linha da tabela para ver o detalhe aqui."));
    }

    // --- Tabela (paginada no Python) ---
    function colunasVisiveis() {
      const mostrarEsc = consulta.modo === "todos" || consulta.filtro === "escondidos";
      return COLUNAS.filter((c) => (c.auto ? mostrarEsc : (!c.opcional || colunasLigadas.has(c.id))));
    }

    function montarCabecalho() {
      linhaCabecalho.replaceChildren();
      for (const c of colunasVisiveis()) {
        const th = el("th", c.n ? "n" : null, c.rot);
        th.dataset.col = c.id;
        if (c.titulo) th.title = c.titulo;
        if (c.ordem) {
          th.dataset.ordem = c.ordem;
          th.tabIndex = 0;
          const ordenar = ctx.proteger(() => {
            if (consulta.ordem === c.ordem) consulta.decrescente = !consulta.decrescente;
            else { consulta.ordem = c.ordem; consulta.decrescente = ["area_m2", "area_computavel_m2", "unidades", "vgv", "atratividade", "pct_meta", "pct_construido"].includes(c.ordem); }
            consulta.pagina = 1;
            return pedirTabela();
          });
          th.addEventListener("click", ordenar);
          th.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); ordenar(); } });
        } else {
          th.classList.add("sem-ordem");
        }
        linhaCabecalho.appendChild(th);
      }
      cabecalhos = Array.from(linhaCabecalho.children);
    }

    function montarMenuColunas() {
      popColunas.replaceChildren(el("div", "grupo-rot", "Colunas opcionais"));
      for (const c of COLUNAS.filter((x) => x.opcional)) {
        const rot = el("label", "chk");
        const cx = el("input");
        cx.type = "checkbox";
        cx.dataset.col = c.id;
        cx.checked = colunasLigadas.has(c.id);
        cx.addEventListener("change", ctx.proteger(() => {
          if (cx.checked) colunasLigadas.add(c.id); else colunasLigadas.delete(c.id);
          try { localStorage.setItem(CHAVE_COLUNAS, JSON.stringify(Array.from(colunasLigadas))); } catch (e) { /* sem localStorage */ }
          montarCabecalho();
          if (tabela) renderizarTabela();
        }));
        rot.appendChild(cx);
        rot.appendChild(el("span", null, c.rot));
        popColunas.appendChild(rot);
      }
      popColunas.appendChild(el("p", "nota", "“Escondido por” aparece sozinha quando os escondidos entram na lista."));
    }

    // Menus ▾ do cabeçalho da lista (Filtros, Colunas, Exportar): um aberto por vez; Esc ou clique fora fecha.
    const menusPop = Array.from(ctx.raiz.querySelectorAll(".res-topo .menu-pop"));
    function fecharMenus(exceto) {
      for (const m of menusPop) {
        if (m === exceto) continue;
        m.querySelector(".pop").classList.add("hidden");
        m.querySelector(":scope > button").setAttribute("aria-expanded", "false");
      }
    }
    for (const m of menusPop) {
      const bt = m.querySelector(":scope > button");
      const pop = m.querySelector(".pop");
      bt.addEventListener("click", (e) => {
        e.stopPropagation();
        fecharMenus(m);
        pop.classList.toggle("hidden");
        bt.setAttribute("aria-expanded", pop.classList.contains("hidden") ? "false" : "true");
      });
      pop.addEventListener("click", (e) => e.stopPropagation());
    }
    document.addEventListener("click", () => fecharMenus(null));
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") fecharMenus(null); });

    function retratoDaLinha(l) {
      return {
        chave: l.ids.join("+"), ids: l.ids.slice(), sql: l.sql, endereco: l.endereco, tipo: l.tipo,
        area_m2: l.area_m2, area_computavel_m2: l.area_computavel_m2, vgv: l.vgv,
        zona: l.ids.length === 1 ? l.zonas : null, ca: l.ids.length === 1 ? Number(String(l.ca).replace(",", ".")) : null,
        estacao: l.estacao || null, dist_estacao_m: l.estacao ? l.dist_estacao_m : null
      };
    }

    function linhaVazia(texto) {
      const tr = el("tr");
      const td = el("td", "vazio", texto);
      td.colSpan = cabecalhos.length;
      tr.appendChild(td);
      return tr;
    }

    function preencherOpcoes(sel, valores, rotuloTodos, atual) {
      sel.replaceChildren(el("option", null, rotuloTodos));
      sel.firstChild.value = "";
      for (const v of valores) {
        const o = el("option", null, v);
        o.value = v;
        sel.appendChild(o);
      }
      sel.value = valores.includes(atual) ? atual : "";
    }

    async function pedirTabela() {
      if (!dados) return;
      const meu = ++contadorTabela;
      const res = await chamar("prospectar_tabela", Object.assign({}, consulta));
      if (meu !== contadorTabela) return;
      if (!res.ok) { msgE(res.erro, "erro"); return; }
      tabela = res;
      renderizarTabela();
    }

    function celula(tr, texto, cls) {
      const td = el("td", cls || null, texto);
      td.title = texto == null ? "" : String(texto);  // célula é cortada com reticências: o texto inteiro fica no balão
      tr.appendChild(td);
    }

    function marcarLinhas() {
      corpoTabela.querySelectorAll("tr[data-chave]").forEach((tr) => tr.classList.toggle("sel", tr.dataset.chave === selecionado));
    }

    function renderizarTabela() {
      montarCabecalho();
      preencherOpcoes(selZona, tabela.opcoes.zonas, "Todas", consulta.zona);
      preencherOpcoes(selUso, tabela.opcoes.usos, "Todos", consulta.uso);
      const nFiltros = (consulta.zona ? 1 : 0) + (consulta.uso ? 1 : 0);
      btnFiltrosN.textContent = nFiltros ? " (" + nFiltros + ")" : "";
      rotuloVerTodas.textContent = "Mostrar todas (" + fmt.inteiro.format(tabela.total_filtrado) + ")";
      chkVerTodas.checked = consulta.ver_todas;
      const cabe = tabela.total_filtrado <= tabela.top_padrao;
      chkVerTodas.closest("label").classList.toggle("hidden", cabe && !consulta.ver_todas);
      pagInfo.textContent = consulta.ver_todas
        ? fmt.inteiro.format(tabela.total_filtrado) + " linhas · página " + tabela.pagina + " de " + tabela.n_paginas
        : "Mostrando " + fmt.inteiro.format(Math.min(tabela.top_padrao, tabela.total_filtrado)) + " de " + fmt.inteiro.format(tabela.total_filtrado);
      btnPagAnt.closest(".paginas").classList.toggle("hidden", !consulta.ver_todas || tabela.n_paginas <= 1);
      btnPagAnt.disabled = !consulta.ver_todas || tabela.pagina <= 1;
      btnPagProx.disabled = !consulta.ver_todas || tabela.pagina >= tabela.n_paginas;
      cabecalhos.forEach((th) => {
        if (th.dataset.ordem === consulta.ordem) th.setAttribute("aria-sort", consulta.decrescente ? "descending" : "ascending");
        else th.removeAttribute("aria-sort");
      });
      contadores.forEach((c) => c.setAttribute("aria-pressed", c.dataset.tipo === consulta.filtro ? "true" : "false"));
      if (!tabela.linhas.length) {
        corpoTabela.replaceChildren(linhaVazia(dados.entorno.candidatos.length || consulta.modo === "todos"
          ? "Nenhuma linha para o filtro escolhido." : "Nenhuma oportunidade com a meta e a triagem atuais."));
        return;
      }
      const frag = document.createDocumentFragment();
      for (const l of tabela.linhas) {
        const tr = el("tr");
        tr.dataset.chave = l.chave;
        tr.tabIndex = 0;
        if (l.escondido_por) tr.classList.add("escondida");
        else if (l.tipo === "lote" && !l.bate_meta) tr.classList.add("abaixo");
        if (l.chave === selecionado) tr.classList.add("sel");
        const cols = colunasVisiveis().map((c) => c.id);
        const tem = (id) => cols.includes(id);
        // ☆ comparar (sem abrir o detalhe)
        const tdCmp = el("td", "col-cmp");
        const retrato = retratoDaLinha(l);
        const estrela = el("button", "bt-estrela", window.RaioX.comparar.tem(retrato.chave) ? "★" : "☆");
        estrela.type = "button";
        estrela.setAttribute("aria-pressed", window.RaioX.comparar.tem(retrato.chave) ? "true" : "false");
        estrela.title = "Marcar para comparar";
        estrela.setAttribute("aria-label", "Comparar " + l.sql);
        estrela.addEventListener("click", ctx.proteger((e) => {
          e.stopPropagation();
          const marcado = window.RaioX.comparar.alternar(retrato);
          estrela.textContent = marcado ? "★" : "☆";
          estrela.setAttribute("aria-pressed", marcado ? "true" : "false");
          if (detalheAtual) mostrarDetalhe(detalheAtual);
        }));
        tdCmp.appendChild(estrela);
        tr.appendChild(tdCmp);
        const tdTipo = el("td");
        const cat = l.escondido_por ? "escondido" : l.tipo;
        const bola = el("span", "bola");
        bola.style.background = COR[cat] || COR.lote;
        tdTipo.appendChild(bola);
        const nLotes = l.ids.length > 1 ? " (" + l.ids.length + ")" : "";
        const rotTipo = l.escondido_por ? "Escondido" : (l.tipo === "lote" && !l.bate_meta ? "Abaixo" : (ROTULO_TIPO[l.tipo] || l.tipo) + nLotes);
        tdTipo.appendChild(document.createTextNode(rotTipo));
        tdTipo.title = l.escondido_por ? "Escondido: " + l.escondido_por : (l.tipo === "lote" && !l.bate_meta ? "Abaixo da meta" : rotTipo);
        tdTipo.classList.add("tipo-" + l.tipo);
        tr.appendChild(tdTipo);
        const tdEnd = el("td", "col-end");
        tdEnd.appendChild(el("div", "end", l.endereco || "—"));
        tdEnd.appendChild(el("div", "sql", l.sql));
        tdEnd.title = (l.endereco || "—") + " · SQL " + l.sql;
        tr.appendChild(tdEnd);
        celula(tr, l.zonas);
        celula(tr, fmt.inteiro.format(l.area_m2), "n");
        celula(tr, l.ca.replace(".", ","), "n");
        const tdAtr = el("td", "n col-atrat");
        if (l.atratividade == null) {
          tdAtr.textContent = "—";
        } else {
          const faixa = l.atratividade >= 75 ? "alta" : (l.atratividade >= 45 ? "media" : "baixa");
          tdAtr.appendChild(el("span", "pill-atrat " + faixa, String(l.atratividade)));
        }
        tdAtr.title = l.atratividade_resumo || "Atratividade (0–100)";
        tr.appendChild(tdAtr);
        const tdVgv = el("td", "n", "R$ " + umaCasa.format(l.vgv / 1e6) + " mi");
        tdVgv.title = fmt.moeda.format(l.vgv);
        tr.appendChild(tdVgv);
        celula(tr, l.pct_meta == null ? "—" : fmt.inteiro.format(l.pct_meta) + "%", "n" + (l.pct_meta >= 100 ? " ok-meta" : ""));
        celula(tr, l.estacao ? l.estacao + (l.dist_estacao_m == null ? "" : " · " + fmt.inteiro.format(l.dist_estacao_m) + " m") : "—", "col-estacao");
        // Alertas: fatos, não julgamento. ⚠ = bloqueio de uso e porte; depois as restrições presentes.
        const tdAl = el("td", "col-alertas");
        const textos = [];
        if (l.uso_porte_bloqueios.length) {
          const sel = el("span", "selo-alerta", "⚠ uso/porte");
          tdAl.appendChild(sel);
          textos.push("Bloqueio de uso e porte: " + l.uso_porte_bloqueios.join(" · "));
        }
        for (const sn of l.sinais) { tdAl.appendChild(el("span", "chip-sinal", sn)); textos.push(sn); }
        if (!textos.length) tdAl.appendChild(document.createTextNode("—"));
        tdAl.title = textos.length ? textos.join("\n") : "Sem alertas";
        tr.appendChild(tdAl);
        if (tem("computavel")) celula(tr, fmt.inteiro.format(l.area_computavel_m2), "n");
        if (tem("unidades")) celula(tr, fmt.inteiro.format(l.unidades), "n");
        if (tem("uso")) celula(tr, l.uso || "—");
        if (tem("construido")) celula(tr, l.pct_construido == null ? "—" : fmt.inteiro.format(l.pct_construido) + "%", "n");
        if (tem("escondido_por")) celula(tr, l.escondido_por || "—");
        tr.title = l.sql + " · " + l.endereco;
        tr.addEventListener("click", ctx.proteger(() => selecionar(l.chave, false)));
        tr.addEventListener("keydown", ctx.proteger((e) => { if (e.key === "Enter") { e.preventDefault(); return selecionar(l.chave, false); } return undefined; }));
        frag.appendChild(tr);
      }
      corpoTabela.replaceChildren(frag);
    }


    function filtrar(tipo) {
      consulta.filtro = tipo;
      consulta.pagina = 1;
      contadores.forEach((c) => c.setAttribute("aria-pressed", c.dataset.tipo === tipo ? "true" : "false"));
      return pedirTabela();
    }
    // Contador clicável: filtra pelo tipo; clicar de novo volta para todas.
    contadores.forEach((c) => c.addEventListener("click", ctx.proteger(() => filtrar(consulta.filtro === c.dataset.tipo ? "todas" : c.dataset.tipo))));
    selZona.addEventListener("change", ctx.proteger(() => { consulta.zona = selZona.value || null; consulta.pagina = 1; return pedirTabela(); }));
    selUso.addEventListener("change", ctx.proteger(() => { consulta.uso = selUso.value || null; consulta.pagina = 1; return pedirTabela(); }));
    if (chkVert) chkVert.addEventListener("change", ctx.proteger(() => { consulta.esconder_verticalizados = chkVert.checked; consulta.pagina = 1; return pedirTabela(); }));
    chkVerTodas.addEventListener("change", ctx.proteger(() => { consulta.ver_todas = chkVerTodas.checked; consulta.pagina = 1; return pedirTabela(); }));
    btnPagAnt.addEventListener("click", ctx.proteger(() => { consulta.pagina -= 1; return pedirTabela(); }));
    btnPagProx.addEventListener("click", ctx.proteger(() => { consulta.pagina += 1; return pedirTabela(); }));

    // --- Modo de exibição ---
    async function definirModo(modo) {
      consulta.modo = modo;
      // "Todos os lotes" abre com "Ver todas" ligado (paginado); o analista pode voltar às 15 primeiras.
      consulta.ver_todas = modo === "todos";
      consulta.pagina = 1;
      chipOutros.setAttribute("aria-pressed", modo === "todos" ? "true" : "false");
      chipOutros.setAttribute("aria-checked", modo === "todos" ? "true" : "false");
      agendarTodos();
      await pedirTabela();
    }
    chipOutros.addEventListener("click", ctx.proteger(() => definirModo(chipOutros.getAttribute("aria-pressed") === "true" ? "oportunidades" : "todos")));

    // Modo "Todos os lotes" no mapa: só os lotes do retângulo visível (o Python corta pela área).
    function agendarTodos() {
      if (timerTodos) clearTimeout(timerTodos);
      timerTodos = setTimeout(ctx.proteger(carregarTodos), 300);
    }

    async function carregarTodos() {
      const meu = ++contadorTodos;
      if (camadaTodos && (consulta.modo !== "todos" || !dados)) { mapa.map.removeLayer(camadaTodos); camadaTodos = null; }
      if (consulta.modo !== "todos" || !dados) { avisoTodos.classList.add("hidden"); return; }
      if (mapa.map.getZoom() < ZOOM_MIN_TODOS) {
        if (camadaTodos) { mapa.map.removeLayer(camadaTodos); camadaTodos = null; }
        avisoTodos.textContent = "Todos os lotes: aproxime o mapa para desenhar os " + fmt.inteiro.format(dados.area.n_lotes) + " lotes da área (a tabela já lista todos).";
        avisoTodos.classList.remove("hidden");
        return;
      }
      const b = mapa.map.getBounds();
      const res = await chamar("prospectar_mapa_lotes", [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()], mapa.map.getZoom());
      if (meu !== contadorTodos) return;
      if (!res.ok) { avisoTodos.textContent = res.erro; avisoTodos.classList.remove("hidden"); return; }
      if (camadaTodos) { mapa.map.removeLayer(camadaTodos); camadaTodos = null; }
      if (res.truncado) {
        avisoTodos.textContent = fmt.inteiro.format(res.n) + " lotes neste trecho (o mapa desenha até " + fmt.inteiro.format(res.limite) + "): aproxime mais.";
        avisoTodos.classList.remove("hidden");
        return;
      }
      avisoTodos.classList.add("hidden");
      camadaTodos = L.geoJSON(res.geojson, {
        pane: "camadas",
        style: estiloTodos,
        onEachFeature: (f, layer) => {
          const p = f.properties;
          layer.bindTooltip(p.sql + " · " + fmt.inteiro.format(p.area_m2) + " m² · " + fmt.moeda.format(p.vgv) + (p.escondido_por ? " · escondido: " + p.escondido_por : ""), { sticky: true });
          layer.on("click", ctx.proteger((e) => {
            L.DomEvent.stopPropagation(e);
            if (ferramenta !== "lote") return aoClicarMapa(e.latlng);
            return selecionar(p.chave, true);
          }));
        }
      }).addTo(mapa.map);
      if (camadaCandidatos && mapa.map.hasLayer(camadaCandidatos)) camadaCandidatos.bringToFront();
    }
    mapa.map.on("moveend", ctx.proteger(() => { if (consulta.modo === "todos") agendarTodos(); }));

    // --- Seleção e detalhe: escolher uma linha (ou um lote no mapa) põe o terreno em foco ---
    async function selecionar(chave, veioDoMapa, semFoco) {
      selecionado = chave;
      marcarLinhas();
      if (!semFoco && painelDetalhe.classList.contains("recolhido")) {
        definirPainelRecolhido(painelDetalhe, setaDetalhe, false, "▶", "◀");
      }
      const linha = corpoTabela.querySelector('tr[data-chave="' + chave + '"]');
      if (linha && veioDoMapa) linha.scrollIntoView({ block: "nearest" });
      const layer = camadasPorChave.get(chave);
      if (layer && !veioDoMapa) {
        const b = layer.getBounds();
        if (b.isValid()) mapa.map.fitBounds(b, { padding: [50, 50], maxZoom: 18 });
      }
      const meu = ++contadorDetalhe;
      detalheEl.replaceChildren(carregandoLinha("Abrindo o detalhe…"));
      const res = await chamar("prospectar_detalhe", chave);
      if (meu !== contadorDetalhe) return;
      if (!res.ok && semFoco) {
        // Seleção automática do lote em foco depois de um cálculo: fora da área, mostra o cartão do foco.
        selecionado = null;
        marcarLinhas();
        const f = focoComum.atual();
        if (f) mostrarCartaoFoco(f, "O terreno escolhido não está entre os lotes da área.");
        return;
      }
      if (!res.ok) { detalheEl.replaceChildren(el("p", "msg erro", res.erro)); return; }
      detalheAtual = res.detalhe;
      const ids = res.detalhe.lotes.map((l) => l.cd_identificador);
      const f = focoComum.atual();
      if (!semFoco && !(f && focoComum.mesmosIds(f.ids, ids))) await focoComum.definir(ids, "prospectar");
      mostrarDetalhe(res.detalhe);
    }

    function dl(pares) {
      const lista = el("dl", "dl");
      for (const [rot, val, cls] of pares) {
        lista.appendChild(el("dt", null, rot));
        lista.appendChild(el("dd", cls || null, val));
      }
      return lista;
    }

    function botao(texto, cls, fn) {
      const b = el("button", "bt" + (cls ? " " + cls : ""), texto);
      b.type = "button";
      b.addEventListener("click", ctx.proteger(fn));
      return b;
    }

    // Garante o foco nestes ids e leva à aba pedida (Raio-X ou Simulador).
    async function focarEIr(ids, aba) {
      const f = focoComum.atual();
      if (!(f && focoComum.mesmosIds(f.ids, ids))) await focoComum.definir(ids, "prospectar");
      return window.RaioX.ativarAba(aba);
    }

    function retratoDe(d) {
      const unico = d.lotes.length === 1 ? d.lotes[0] : null;
      return {
        chave: d.lotes.map((l) => l.cd_identificador).join("+"),
        ids: d.lotes.map((l) => l.cd_identificador),
        sql: d.lotes.map((l) => l.sql).join(" + "),
        endereco: d.lotes.map((l) => l.endereco || "—").join(" + "),
        tipo: d.tipo,
        area_m2: d.area_m2,
        area_computavel_m2: d.area_computavel_m2,
        vgv: d.vgv,
        zona: unico ? unico.zona : null,
        ca: unico ? unico.ca : null,
        estacao: unico && unico.estacao ? unico.estacao : null,
        dist_estacao_m: unico && unico.estacao ? unico.dist_estacao_m : null
      };
    }

    function acoesDoTerreno(ids, d) {
      const f = focoComum.atual();
      const emFoco = Boolean(f && focoComum.mesmosIds(f.ids, ids));
      const acoes = el("div", "acoes-v");
      if (emFoco) {
        const btnEscolhido = el("button", "bt pri", "Terreno escolhido");
        btnEscolhido.type = "button";
        btnEscolhido.disabled = true;
        acoes.appendChild(btnEscolhido);
      } else {
        acoes.appendChild(botao("Escolher este terreno", "pri", () => focoComum.definir(ids, "prospectar")));
      }
      if (d) {
        const retrato = retratoDe(d);
        const marcado = window.RaioX.comparar.tem(retrato.chave);
        acoes.appendChild(botao(marcado ? "★ Na comparação (tirar)" : "☆ Comparar", null, () => { window.RaioX.comparar.alternar(retrato); mostrarDetalhe(d); }));
      }
      acoes.appendChild(el("p", "nota", "Escolher = ele vira o “terreno escolhido” lá em cima; o Raio-X e o Simulador abrem com ele."));
      return acoes;
    }

    function mostrarDetalhe(d) {
      const frag = document.createDocumentFragment();
      const cat = d.escondido_por ? "escondido" : d.tipo;
      frag.appendChild(el("span", "tag tag-" + cat, (d.escondido_por ? "Escondido · " : "") + (ROTULO_TIPO[d.tipo] || d.tipo) + (d.lotes.length > 1 ? " de " + d.lotes.length + " lotes" : "")));
      frag.appendChild(el("h2", null, d.lotes.map((l) => l.endereco || "—").join(" + ")));
      const pares = [["SQL", d.lotes.map((l) => l.sql).join(" + ")], ["Área do terreno", fmt.inteiro.format(d.area_m2) + " m²"]];
      if (d.lotes.length === 1) {
        const l = d.lotes[0];
        pares.push(["Zona", l.zona], ["CA", fmt.ca.format(l.ca)]);
        if (l.estacao) pares.push(["Estação mais próxima", l.estacao + " · " + fmt.inteiro.format(l.dist_estacao_m) + " m", "texto"]);
        pares.push(["Uso", (l.uso || "—") + (l.pct_construido == null ? "" : " · " + fmt.inteiro.format(l.pct_construido) + "% construído"), "texto"]);
      }
      pares.push(["Área computável", fmt.inteiro.format(d.area_computavel_m2) + " m²"], ["VGV potencial", fmt.moeda.format(d.vgv)]);
      frag.appendChild(dl(pares));
      const conta = el("ol", "conta");
      for (const passo of d.conta) conta.appendChild(el("li", null, passo));
      frag.appendChild(conta);
      if (d.escondido_por) frag.appendChild(el("p", "msg aviso", "Escondido por: " + d.escondido_por));
      if (d.divisas.length) {
        frag.appendChild(el("div", "sub", "Divisa entre os lotes (mínimo pedido: " + fmt.inteiro.format(d.divisa_minima_m) + " m)"));
        for (const dv of d.divisas) frag.appendChild(el("p", "nota", dv.texto));
      }
      frag.appendChild(el("p", "nota", "Sinais: " + (d.sinais.length ? d.sinais.join(" · ") : "nenhum")));
      if (d.uso_porte.length) {
        frag.appendChild(el("div", "sub", "Uso e porte (motor antigo; fatos, confira na LPUOS)"));
        for (const f of d.uso_porte) frag.appendChild(el("p", f.startsWith("Bloqueia") ? "nota marca-uso" : "nota", f));
      }
      const ids = d.lotes.map((l) => l.cd_identificador);
      frag.appendChild(acoesDoTerreno(ids, d));
      if (d.lotes.length > 1) {
        frag.appendChild(el("div", "sub", "Lotes que compõem"));
        for (const l of d.lotes) {
          const c = el("div", "lote-cartao");
          c.appendChild(el("div", "titulo", l.endereco || "—"));
          c.appendChild(el("div", "nota", "SQL " + l.sql + " · " + fmt.inteiro.format(l.area_m2) + " m² · " + l.zona + " · CA " + fmt.ca.format(l.ca)));
          c.appendChild(el("div", "nota", "Computável " + fmt.inteiro.format(l.area_computavel_m2) + " m² · " + fmt.moeda.format(l.vgv) + (l.sinais.length ? " · " + l.sinais.join(" · ") : "")));
          if (l.escondido_por) c.appendChild(el("div", "nota marca-uso", "Escondido por: " + l.escondido_por));
          c.appendChild(botao("Ver este lote no Raio-X", null, async () => {
            const f = focoComum.atual();
            if (!(f && focoComum.mesmosIds(f.ids, ids))) await focoComum.definir(ids, "prospectar");
            return window.RaioX.pedir("lote", "mostrarLote", l.cd_identificador);
          }));
          frag.appendChild(c);
        }
      }
      detalheEl.replaceChildren(frag);
    }

    // Cartão do foco quando ele não é uma linha da área (clique fora da área, ou foco vindo de outra aba).
    function mostrarCartaoFoco(f, nota) {
      detalheAtual = null;
      const frag = document.createDocumentFragment();
      frag.appendChild(el("span", "tag tag-foco", "Terreno escolhido · " + (ROTULO_TIPO[f.tipo] || f.tipo)));
      frag.appendChild(el("h2", null, f.endereco));
      frag.appendChild(dl([["SQL", f.sql], ["Área do terreno", fmt.inteiro.format(f.area_m2) + " m²"], ["Zona", f.zona], ["CA", fmt.ca.format(f.ca)]]));
      frag.appendChild(el("p", "nota", nota));
      const acoes = el("div", "acoes-v");
      acoes.appendChild(botao("Calcular o círculo de " + inputRaio.value + " m em volta", "pri", calcularCirculoFoco));
      acoes.appendChild(botao("Abrir no Raio-X", null, () => window.RaioX.ativarAba("lote")));
      acoes.appendChild(botao("Simular", null, () => window.RaioX.ativarAba("simulador")));
      frag.appendChild(acoes);
      detalheEl.replaceChildren(frag);
    }

    // --- Enquadramento da vista (B2): espera o layout assentar (2 quadros), mede a faixa livre do mapa
    // (acima da gaveta inferior na vista Candidatos, ou entre Busca e o Cartão da Área na vista Mapa) e só então enquadra.
    const doisQuadros = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
    function faixaLivreDoMapa() {
      const m0 = elMapa.getBoundingClientRect();
      const railDir = 84;
      let esq = railDir, dir = 16, topo = 56, baixo = 76;
      if (gradeProspectar.dataset.vista === "candidatos") {
        if (!painelPassos.classList.contains("recolhido")) {
          esq = Math.max(railDir, painelPassos.getBoundingClientRect().right - m0.left + 12);
        }
        if (!painelDetalhe.classList.contains("recolhido")) {
          dir = Math.max(16, m0.right - painelDetalhe.getBoundingClientRect().left + 12);
        }
        const rTop = painelResultados.getBoundingClientRect().top;
        if (rTop > m0.top && rTop < m0.bottom) {
          baixo = Math.max(40, m0.bottom - rTop + 12);
        }
      } else {
        esq = painelPassos.classList.contains("recolhido") ? railDir : Math.max(railDir, painelPassos.getBoundingClientRect().right - m0.left + 12);
        const limDir = Math.min(
          painelDetalhe.classList.contains("recolhido") ? m0.right : painelDetalhe.getBoundingClientRect().left,
          cartaoArea.classList.contains("hidden") ? m0.right : cartaoArea.getBoundingClientRect().left
        );
        dir = Math.max(16, m0.right - limDir + 12);
      }
      // a faixa livre precisa de pelo menos 160 px: se não couber, reparte as folgas
      const sobra = m0.width - esq - dir;
      if (sobra < 160) { const k = Math.max(0, m0.width - 160) / Math.max(1, esq + dir); esq *= k; dir *= k; }
      return { m0, esq, dir, topo, baixo };
    }
    async function enquadrarVista() {
      await doisQuadros();
      mapa.invalidar();
      if (!camadaArea) return;
      const b = camadaArea.getBounds();
      if (!b.isValid()) return;
      const { esq, dir, topo, baixo } = faixaLivreDoMapa();
      mapa.map.fitBounds(b, { paddingTopLeft: [esq + 16, topo + 16], paddingBottomRight: [dir + 16, baixo + 16], animate: false });
    }
    let timerReenquadrar = null;
    new ResizeObserver(() => {
      if (!ctx.ativa() || gradeProspectar.dataset.vista !== "candidatos" || !camadaArea) return;
      clearTimeout(timerReenquadrar);
      timerReenquadrar = setTimeout(ctx.proteger(enquadrarVista), 120);
    }).observe(elMapa);

    // --- Exportações ---
    async function exportar(botaoEl, pedido, rotuloOk) {
      const original = botaoEl.textContent;
      botaoEl.textContent = "Exportando…";
      botaoEl.disabled = true;
      try {
        const res = await pedido();
        msgE(res.ok ? rotuloOk + ": " + res.caminho : res.erro, res.ok ? "ok" : "erro");
      } finally {
        botaoEl.textContent = original;
        atualizarBotoes();
      }
    }
    btnCsv.addEventListener("click", ctx.proteger(() => exportar(btnCsv,
      () => chamar("prospectar_exportar_csv", Object.assign({}, consulta)), "CSV gravado (as linhas da tabela)")));
    btnKmzEntorno.addEventListener("click", ctx.proteger(() => exportar(btnKmzEntorno,
      () => chamar("prospectar_exportar_kmz"), "KMZ do entorno gravado")));

    montarCabecalho();
    montarMenuColunas();
    limparEntorno();
    escolherFerramenta("lote");

    telaPronta = true;
    atualizarEtapa();
    return {
      async aoPonteProntas() {
        await mapa.montarListaVer();
        const btnLeg = ctx.raiz.querySelector("#pr-legenda .leg-topo");
        if (btnLeg && btnLeg.textContent.includes("▾")) btnLeg.click();
        montarChipsCamadas();
        const op = await chamar("prospectar_opcoes");
        if (!op.ok) throw new Error(op.erro);
        montarTriagem(op.triagem);
        sincronizarMeta();
        await atualizarRegioes();
        await atualizarProntas();
      },
      aoMudarPremissas(motivo) {
        const p = window.RaioX.premissas.atuais();
        sincronizarMeta();
        if (motivo === "carga") { escreverRaio(p.raio_entorno_m); return undefined; }
        if (motivo !== "alteracao" || !dados) return undefined;
        return executarArea("Recalculando com as premissas novas…", "prospectar_recalcular", [premissasOuErro()]);
      },
      aoAtivar() { mapa.invalidar(); },
      // Foco mudou (aqui ou noutra aba): contorno laranja no mapa e o estado do detalhe.
      aoMudarFoco(f, origem) {
        desenharFoco(f);
        atualizarBotoes();
        if (origem === "prospectar") { if (detalheAtual) mostrarDetalhe(detalheAtual); return; }
        selecionado = null;
        marcarLinhas();
        if (f) mostrarCartaoFoco(f, dados ? "Terreno escolhido noutra aba." : "Escolha a área de busca ou calcule o círculo em volta dele.");
        else detalheEl.replaceChildren(el("p", "vazio-painel", "Clique num lote no mapa (L) ou numa linha da tabela para ver o detalhe aqui."));
      },
      soltarArquivo: (arquivo) => carregarArquivo(arquivo),
      // Vista da aba (mapa × candidatos): o trilho e o caminho do topo chamam isto.
      aoMudarVista(vista) {
        if (gradeProspectar.dataset.vista === vista) return;
        gradeProspectar.dataset.vista = vista;
        if (vista === "candidatos") {
          definirPainelRecolhido(painelPassos, setaPassos, true, "◀", "▶");
          definirPainelRecolhido(painelResultados, setaResultados, false, "▼", "▲");
          passoMeta.open = true;
        } else if (dados) {
          definirPainelRecolhido(painelPassos, setaPassos, true, "◀", "▶");
        }
        atualizarEtapa();
        enquadrarVista();
      },
      irParaVistaLista() { window.RaioX.ativarAba("prospectar", "candidatos"); },
      // Aba Regiões: abre uma região salva no Mapa (o mesmo caminho do botão "Abrir" do passo 1).
      async abrirRegiaoPorId(ident) {
        await atualizarRegioes();
        selRegioes.value = ident;
        limparPonto();
        await executarArea("Calculando a região salva…", "prospectar_abrir_regiao", [ident, premissasOuErro()]);
      },
      // Barra do foco: "Ver entorno" = círculo em volta do terreno em foco.
      async verEntornoDoFoco(raio) {
        if (raio != null) escreverRaio(raio);
        const f = focoComum.atual();
        if (f) enquadrarFoco(f);
        await calcularCirculoFoco();
      },
      // Ganchos do autoteste (comum.js): os mesmos caminhos dos botões, do teclado e do clique no mapa.
      teclar(tecla) { document.dispatchEvent(new KeyboardEvent("keydown", { key: tecla, bubbles: true })); },
      clicarMapaEm: (lat, lng) => aoClicarMapa(L.latLng(lat, lng)),
      usarAreaPronta: (nome) => areaPronta(nome),
      definirModo: (modo) => definirModo(modo),
      filtrar: (tipo) => filtrar(tipo),
      async marcarPontoEm(lat, lng, raio) {
        escolherFerramenta("raio");
        escreverRaio(raio);
        marcarPonto(L.latLng(lat, lng));
        const previa = Boolean(circuloPrevia) && Math.round(circuloPrevia.getRadius()) === raio;
        await calcularPonto();
        return previa;
      },
      async isocronaEm(lat, lng, modo, tempos) {
        escolherFerramenta("isocrona");
        await carregarEstadoIso();
        isoModo.value = modo;
        ctx.raiz.querySelectorAll(".pr-iso-min").forEach((c) => { c.checked = tempos.includes(Number(c.value)); });
        marcarOrigemIso(L.latLng(lat, lng));
        await mostrarIsocronas();
        const feicoes = geoIso ? geoIso.features.map((f) => ({ minutos: f.properties.minutos, km2: f.properties.area_km2 })) : [];
        return {
          feicoes, desenhada: Boolean(camadaIso), info: isoInfo.textContent,
          pode_prospectar: !isoProspectar.disabled, tempos_prospectar: Array.from(isoProspTempo.options).map((o) => o.value),
          limpar_habilitado: !isoLimpar.disabled
        };
      },
      async prospectarIsocrona(minutos) {
        isoProspTempo.value = String(minutos);
        isoProspectar.click();
        for (let i = 0; i < 200 && (calculando || !dados); i++) await new Promise((r) => setTimeout(r, 100));
      },
      limparIsocrona() { isoLimpar.click(); return { habilitado: !isoLimpar.disabled, info: isoInfo.textContent, camada: Boolean(camadaIso) }; },
      async desenharAreaEm(pontos, nome) {
        escolherFerramenta("desenho");
        for (const [lat, lng] of pontos) aoClicarMapa(L.latLng(lat, lng));
        aoClicarMapa(L.latLng(pontos[pontos.length - 1][0], pontos[pontos.length - 1][1]));  // duplo clique
        const n = vertices.length;
        inputDesenhoNome.value = nome || "";
        await fecharArea();
        return n;
      },
      async desenharTodosEm(lat, lng, zoom) {
        mapa.map.setView([lat, lng], zoom, { animate: false });
        if (timerTodos) clearTimeout(timerTodos);
        const t0 = performance.now();
        await carregarTodos();
        let n = 0;
        if (camadaTodos) camadaTodos.eachLayer(() => { n += 1; });
        return { lotes_desenhados: n, ms: Math.round(performance.now() - t0), aviso: avisoTodos.classList.contains("hidden") ? null : avisoTodos.textContent };
      },
      estadoTela: () => {
        const contagens = {};
        contadores.forEach((c) => { const b = c.querySelector("b[data-n]"); if (b) contagens[b.dataset.n] = Number(b.textContent.replace(/\D/g, "")); });
        return {
          contagens,
          area: areaInfoEl.textContent,
          resumo_area: resArea.textContent,
          ferramenta,
          cursor: getComputedStyle(elMapa).cursor,
          linhas: corpoTabela.querySelectorAll("tr[data-chave]").length,
          total_filtrado: tabela ? tabela.total_filtrado : null,
          modo: consulta.modo,
          selecionado: detalheEl.textContent,
          colunas: cabecalhos.map((th) => th.dataset.col),
          estrelas: corpoTabela.querySelectorAll(".bt-estrela").length,
          linhas_com_bloqueio: tabela ? tabela.linhas.filter((l) => l.uso_porte_bloqueios.length).map((l) => l.chave) : [],
          linhas_com_selo: Array.from(corpoTabela.querySelectorAll("tr[data-chave]")).filter((tr) => tr.querySelector(".selo-alerta")).map((tr) => tr.dataset.chave)
        };
      },
      faixaLivre: () => {
        const { m0, esq, dir } = faixaLivreDoMapa();
        const b = camadaArea ? camadaArea.getBounds() : null;
        if (!b || !b.isValid()) return null;
        const no = mapa.map.latLngToContainerPoint(b.getNorthWest()), se = mapa.map.latLngToContainerPoint(b.getSouthEast());
        return { livre: [Math.round(esq), Math.round(m0.width - dir)], area: [Math.round(no.x), Math.round(se.x)], largura_mapa: Math.round(m0.width), zoom: mapa.map.getZoom() };
      },
      clicarEstrelaPrimeira() { const b = corpoTabela.querySelector(".bt-estrela"); if (b) b.click(); return Boolean(b); },
      enquadrar: () => enquadrarVista(),
      selecionarPrimeira: async (tipo) => {
        const tr = Array.from(corpoTabela.querySelectorAll("tr[data-chave]")).find((x) => !tipo || x.querySelector(".tipo-" + tipo));
        if (tr) await selecionar(tr.dataset.chave, false);
        return tr ? tr.dataset.chave : null;
      }
    };
  }

  window.RaioX.registrarAba("prospectar", "Prospectar", iniciar);
})();
