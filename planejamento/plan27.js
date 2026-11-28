/* Planejamento 2027 · sazonalidade, projeção de faturamento e campanhas por cliente/setor.
   Dados: plan27_clientes (setor, base mensal, crescimento) e plan27_meses (meta, campanha, ação, responsável, status). Acesso: equipe edita tudo; cliente (RLS) vê só a própria empresa, em leitura. */
(function () {
"use strict";
const CFG = window.VITAL_CONFIG;
const sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true } });
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const MES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const MC = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const brl = (v) => (v == null || isNaN(v)) ? "–" : Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const mil = (v) => Math.abs(v) >= 1e6 ? (v / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + " mi" : (v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " mil";
const toast = (t) => { const d = document.createElement("div"); d.className = "toast"; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2600); };

/* ---------- calendário comercial geral ---------- */
const DATAS = ["Volta às aulas, IPVA e IPTU", "Carnaval", "Dia do Consumidor (15/03)", "Páscoa", "Dia das Mães e noivas", "Dia dos Namorados e festas juninas", "Férias escolares", "Dia dos Pais", "Dia do Cliente (15/09)", "Dia das Crianças", "1ª parcela do 13º e Black Friday", "2ª parcela do 13º e Natal"];

/* Tendências 2027 comuns (reforma tributária) */
const REFORMA = [
  ["CBS em vigor", "Em 2027 a CBS entra com alíquota cheia e o PIS/COFINS deixa de existir. Revisar preços, notas fiscais e créditos."],
  ["Simples Nacional: decisão do IBS/CBS", "Quem vende para empresas pode recolher IBS/CBS por fora do Simples para gerar crédito ao cliente. Simular antes de optar."],
  ["Imposto Seletivo", "Começa em 2027 sobre produtos como bebidas, cigarros e veículos. Afeta preço de quem vende esses itens."],
];

/* Setores: índice de sazonalidade de referência (1 = mês médio), picos, vales, tendências e campanhas sugeridas por mês */
const SETORES = {
  contabil: { nome: "Contabilidade e consultoria (Vital)", idx: [0.902, 0.875, 0.964, 0.918, 1.170, 0.979, 1.125, 1.108, 0.992, 0.999, 0.911, 1.056], hist: true,
    picos: "Maio (IRPF), julho e agosto (ITR e diagnósticos)", vales: "Janeiro, fevereiro, abril e novembro",
    tend: [["Reforma tributária", "2027 é o ano da CBS: todo cliente precisa de revisão de regime e de preço. É a maior oportunidade de diagnóstico pago."], ["CNPJ do produtor", "Dispensado até 2028, mas quem vende para empresas pode se antecipar. Oferecer análise ao produtor."], ["Recorrência", "Converter clientes de declarações avulsas em contratos mensais de assessoria."]],
    camp: ["Plano anual 12 por 10 e revisão do regime (opção pelo Simples até 31/01)", "Pré-venda do IRPF 2027 com preço de 2026 até 28/02", "Mutirão de IRPF, LCDPR e check-up fiscal com indicação premiada", "Entrega do IRPF com cobrança na entrega", "Retificações e malha fina; pico do ano", "Diagnóstico financeiro do 2º semestre para o produtor", "BPO financeiro e painel com 1º mês grátis para clientes atuais", "ITR e georreferenciamento: contato ativo com todos os imóveis da carteira", "DITR até o prazo de setembro e campanha de fechamento do ano", "Planejamento tributário 2028 e diagnóstico da reforma", "Green Friday: check-up grátis, IR com preço antigo e até 40% na tabela", "Reajuste anual dos contratos e fechamento do ano dos clientes"] },
  confeitaria: { nome: "Confeitaria e alimentação", idx: [0.8, 0.85, 0.9, 1.45, 1.25, 1.1, 0.85, 0.85, 0.85, 0.95, 1.0, 1.55],
    picos: "Páscoa, Dia das Mães, Namorados e Natal", vales: "Janeiro, março, julho a setembro",
    tend: [["Cesta básica", "Vários insumos (farinha, leite, ovos, açúcar) têm alíquota reduzida ou zero de IBS/CBS. Revisar o custo e o preço."], ["Encomenda antecipada", "Clientes compram cada vez mais por WhatsApp e Instagram com retirada agendada: pré-venda com sinal garante o caixa."], ["Ficha técnica", "Com insumos voláteis, atualizar o CMV e o markup todo mês no portal."]],
    camp: ["Bolo e kits de volta às aulas; liquidar estoque de Natal", "Doces de Carnaval; abrir pré-venda de Páscoa com sinal de 50%", "Pré-venda de Páscoa e degustação", "Páscoa: ovos, colombas e kits corporativos", "Dia das Mães e encomendas de casamento", "Namorados e festa junina", "Kits de férias e festa infantil", "Dia dos Pais", "Cardápio de primavera e reativação de clientes", "Dia das Crianças e pré-venda de Natal", "Black Friday com margem calculada e pré-venda de panetones", "Natal: panetones, cestas e encomendas corporativas"] },
  alimentos: { nome: "Açougue e varejo de alimentos", idx: [0.9, 1.05, 0.9, 0.95, 1.0, 1.05, 0.95, 0.95, 0.95, 0.95, 1.05, 1.3],
    picos: "Carnaval, festas juninas e dezembro", vales: "Janeiro, março e fim de mês",
    tend: [["Carnes na cesta básica", "Carnes estão na cesta básica nacional com alíquota zero de IBS/CBS. Conferir a tributação de cada produto."], ["Fidelidade", "Cartão fidelidade e lista de transmissão no WhatsApp sustentam a compra de fim de semana."], ["Margem do pico", "Comprar do fornecedor no vale e pagar depois do pico de dezembro."]],
    camp: ["Promoções de fim de mês e kits econômicos", "Kits de churrasco de Carnaval", "Semana do Cliente e cartão fidelidade", "Páscoa: peixes e bacalhau", "Dia das Mães: almoço em família", "Festa junina e Namorados", "Kits de férias e churrasco de fim de semana", "Dia dos Pais: kit churrasco premium", "Primavera e reativação de clientes", "Feriados prolongados: kits de viagem", "Black Friday com carnes nobres e margem calculada", "Natal e Ano-Novo: encomendas de chester, pernil e cortes nobres"] },
  moveis: { nome: "Móveis e decoração", idx: [0.8, 0.8, 0.9, 0.95, 1.15, 1.0, 0.9, 0.95, 0.95, 1.0, 1.2, 1.4],
    picos: "Maio (noivas), novembro e dezembro", vales: "Janeiro a março",
    tend: [["Crédito ao consumidor", "Venda parcelada com antecipação só quando a taxa for menor que a margem."], ["Sob medida", "Encomenda com sinal financia a produção e reduz estoque parado."], ["Reforma tributária", "Indústria e comércio de móveis passam para a CBS em 2027: rever preço e crédito de insumos."]],
    camp: ["Liquidação de mostruário", "Feira de noivas e encomendas com sinal", "Semana do Cliente e reforma da casa", "Pré-venda para o Dia das Mães", "Dia das Mães e noivas", "Dia dos Namorados: decoração de casal", "Inverno: estofados e ambientes internos", "Dia dos Pais: poltronas e área gourmet", "Primavera: área externa e varanda", "Encomendas para entrega antes do Natal", "Black Friday com pronta-entrega", "Natal: pronta-entrega e cartão-presente"] },
  provedor: { nome: "Provedor de internet e tecnologia", idx: [1.0, 0.98, 0.98, 0.99, 1.0, 1.0, 1.02, 1.0, 1.0, 1.0, 1.01, 1.02],
    picos: "Férias de julho e dezembro (upgrades)", vales: "Pouca sazonalidade; o risco é o cancelamento",
    tend: [["Telecom na CBS", "Telecomunicações ficam com alíquota cheia de IBS/CBS. Rever preço dos planos e créditos de equipamentos."], ["Churn", "O caixa depende de reter clientes: régua de cobrança e atendimento rápido valem mais que promoção."], ["Combos", "Planos com TV, telefone e streaming aumentam o ticket médio."]],
    camp: ["Volta às aulas: planos para estudantes", "Retenção: contato com quem pediu cancelamento", "Semana do Cliente e upgrade de velocidade", "Indicação premiada", "Combo para home office", "Upgrade para as férias", "Férias: velocidade em dobro por 30 dias", "Régua de cobrança e inadimplência", "Pesquisa de satisfação (NPS) e ajustes", "Dia das Crianças: plano gamer", "Black Friday: instalação grátis e plano anual", "Fim de ano: upgrade e fidelidade de 12 meses"] },
  saude: { nome: "Saúde", idx: [0.85, 0.95, 1.08, 1.08, 1.08, 1.05, 1.0, 1.02, 1.0, 1.0, 0.98, 0.91],
    picos: "Março a junho", vales: "Dezembro e janeiro",
    tend: [["Saúde com redução", "Serviços de saúde têm redução de 60% na alíquota de IBS/CBS. Rever contratos e preço."], ["Planos e pacotes", "Pacotes anuais e assinaturas dão previsibilidade ao caixa."], ["Inadimplência", "Cobrar antes das férias de dezembro e janeiro."]],
    camp: ["Check-up de início de ano", "Pacotes anuais com pagamento à vista", "Campanha de prevenção (março)", "Vacinação e saúde da família", "Dia das Mães: check-up da mulher", "Inverno: campanhas respiratórias", "Saúde nas férias", "Agosto: saúde do homem (Dia dos Pais)", "Setembro Amarelo", "Outubro Rosa", "Novembro Azul", "Renovação de planos e cobrança antes das férias"] },
  servicos_agro: { nome: "Serviços para o agro (oficina, peças, máquinas)", idx: [1.0, 1.1, 1.15, 1.05, 0.95, 0.95, 1.05, 1.1, 1.1, 1.05, 0.8, 0.7],
    picos: "Antes da colheita e antes do plantio", vales: "Novembro e dezembro",
    tend: [["Agro com redução", "Insumos e serviços do agro têm redução de 60% no IBS/CBS. Ver o crédito do cliente produtor."], ["Preventiva", "Contrato de manutenção preventiva dá receita fixa nos meses de baixa."], ["Crédito rural", "Clientes com custeio aprovado compram mais: acompanhar o calendário do Plano Safra."]],
    camp: ["Revisão pré-colheita com agenda", "Peças e revisão para a colheita", "Atendimento de colheita 24h", "Revisão pós-colheita", "Contrato de manutenção preventiva", "Revisão para a safrinha", "Atendimento de safrinha", "Revisão pré-plantio", "Plantio: peças e socorro rápido", "Pacote de manutenção para o fim do ano", "Black Friday de peças e lubrificantes", "Planos de manutenção 2028 com pagamento antecipado"] },
  agro: { nome: "Produtor rural", idx: [0.6, 1.2, 1.6, 1.5, 1.1, 0.9, 1.2, 1.1, 0.7, 0.6, 0.7, 0.8],
    picos: "Colheita da safra (fev a abr) e da safrinha (jun a ago)", vales: "Plantio (set a nov) e janeiro",
    tend: [["CNPJ do produtor", "Dispensado até 31/12/2028 para quem fatura menos de R$ 3,6 milhões. Avaliar se vale se antecipar."], ["Agro na reforma", "Produtos e insumos agropecuários com redução de 60% no IBS/CBS e crédito presumido para quem vende a contribuintes."], ["Gestão de risco", "Venda escalonada, travas de preço e CPR protegem o caixa da volatilidade."]],
    camp: ["Planejar a comercialização da safra", "Venda escalonada da safra e travas de preço", "Pico de recebimento: reserva para o plantio", "Quitação de custeio e renegociação", "Planejamento do Plano Safra", "Custeio aprovado e compra de insumos com antecedência", "Comercialização da safrinha", "Compra de insumos para o plantio", "Plantio: controle do caixa e do custeio", "ITR e LCDPR em dia; acompanhamento do plantio", "Fechamento do livro caixa e planejamento do IR", "Planejamento 2028 e reserva para janeiro"] },
  representacao: { nome: "Representação comercial (B2B)", idx: [0.85, 0.9, 1.0, 1.0, 1.05, 1.0, 1.0, 1.05, 1.05, 1.05, 1.05, 1.0],
    picos: "Segundo semestre (pedidos para o fim do ano)", vales: "Janeiro e fevereiro",
    tend: [["Crédito para o cliente B2B", "Quem compra de empresa do Simples quer crédito de IBS/CBS: avaliar o recolhimento por fora."], ["Comissão", "Rever contratos de comissão sobre preço com e sem imposto."], ["Carteira", "Visitas planejadas por curva ABC de clientes."]],
    camp: ["Metas do ano com cada representada", "Visitas à curva A", "Feiras do setor", "Pedidos do Dia das Mães", "Pedidos de inverno", "Revisão de carteira inativa", "Pedidos do segundo semestre", "Pedidos de Dia dos Pais e primavera", "Pedidos de Natal", "Últimos pedidos com entrega no ano", "Black Friday dos lojistas", "Planejamento 2028 com as representadas"] },
  mei: { nome: "MEI e serviços pessoais", idx: [0.95, 1.0, 0.9, 0.95, 1.0, 1.0, 1.0, 0.95, 0.95, 1.0, 1.05, 1.25],
    picos: "Dezembro e datas comemorativas", vales: "Março e agosto",
    tend: [["Limite do MEI", "Acompanhar o faturamento mês a mês para não passar do limite anual."], ["DAS em dia", "Débito automático evita multa e mantém o MEI ativo."], ["Reserva", "Separar 10% do faturamento dos meses bons para os fracos."]],
    camp: ["Volta às aulas e agenda do mês", "Carnaval: horários estendidos", "Pacote mensal para clientes fiéis", "Páscoa", "Dia das Mães", "Namorados", "Férias", "Dia dos Pais", "Indicação premiada", "Dia das Crianças", "Black Friday: pacotes antecipados", "Natal e festas: agenda cheia com sinal"] },
  entidade: { nome: "Entidade e terceiro setor", idx: [1.2, 1.0, 1.0, 1.0, 1.0, 1.0, 0.9, 0.9, 0.95, 0.95, 1.0, 1.1],
    picos: "Janeiro (contribuições anuais) e dezembro (campanhas)", vales: "Julho e agosto",
    tend: [["Imunidade e isenção", "Entidades mantêm benefícios na reforma, mas precisam de documentação em dia."], ["Contribuição associativa", "Cobrança recorrente no boleto ou PIX automático."], ["Prestação de contas", "Relatórios trimestrais aumentam a confiança dos associados."]],
    camp: ["Cobrança das anuidades", "Campanha de novos associados", "Prestação de contas do 1º trimestre", "Evento do semestre", "Parcerias e convênios", "Prestação de contas do semestre", "Campanha de inadimplência", "Eventos de agosto", "Planejamento do 4º trimestre", "Campanha de doações", "Prestação de contas e assembleia", "Campanha de Natal e renovação das anuidades"] },
  pf: { nome: "Pessoa física / a definir", idx: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    picos: "Defina o setor para ver os picos", vales: "–",
    tend: [["Defina o setor", "Escolha o setor do cliente para carregar a curva de sazonalidade e as campanhas."], ["IRPF 2027", "Organizar recibos e informes desde janeiro."], ["Reserva", "Montar reserva de emergência com 6 meses de despesas."]],
    camp: ["", "", "", "", "", "", "", "", "", "", "", ""] },
};

/* ---------- estado ---------- */
const S = { clientes: [], atual: null, meses: {}, ro: false };
function norm(idx) { const m = idx.reduce((a, b) => a + b, 0) / idx.length; return idx.map((v) => v / m); }
/* índice: histórico próprio (quando há 12 meses ou mais) combinado com a curva do setor */
function nHist(c) { return c.hist ? Object.keys(c.hist).length : 0; }
function pesoProprio(c) { return Array.isArray(c.idx) && c.idx.length === 12 ? (nHist(c) >= 24 ? 0.7 : 0.5) : 0; }
function idxDe(c) { const st = SETORES[c.setor] || SETORES.pf, s = norm(st.idx), w = pesoProprio(c); if (!w) return s; const o = norm(c.idx.map(Number)); return norm(s.map((v, i) => w * o[i] + (1 - w) * v)); }
function proj(c) { const id = idxDe(c); const b = Number(c.base_mensal) || 0, g = 1 + (Number(c.crescimento) || 0) / 100; return id.map((v) => Math.round(b * g * v / 10) * 10); }

/* ---------- lista lateral ---------- */
function lista() {
  const q = ($("#busca").value || "").toLowerCase();
  const grupos = {};
  S.clientes.filter((c) => c.cliente.toLowerCase().includes(q)).forEach((c) => { (grupos[c.setor] = grupos[c.setor] || []).push(c); });
  let h = S.ro ? "" : `<button data-v="geral" class="${S.atual === "geral" ? "on" : ""}"><span>📅 Visão geral</span></button>`;
  Object.keys(SETORES).forEach((k) => { const g = grupos[k]; if (!g) return;
    h += `<div class="g">${esc(SETORES[k].nome)}</div>` + g.sort((a, b) => a.cliente.localeCompare(b.cliente, "pt-BR")).map((c) => { const t = proj(c).reduce((a, b) => a + b, 0);
      return `<button data-c="${esc(c.cliente)}" class="${S.atual === c.cliente ? "on" : ""}"><span>${esc(c.cliente)}</span><small>${t ? mil(t) : "sem base"}</small></button>`; }).join(""); });
  $("#lista").innerHTML = h;
  $("#lista").querySelectorAll("button").forEach((b) => b.onclick = () => { if (b.dataset.v) geral(); else abrir(b.dataset.c); });
}

/* ---------- gráfico de barras ---------- */
function barras(vals, metas, alto) {
  const H = alto || 220, W = 760, left = 10, base = H - 26, top0 = 16, mx = Math.max(1, ...vals, ...metas.filter((m) => m != null)) * 1.08;
  const media = vals.reduce((a, b) => a + b, 0) / 12, band = (W - left) / 12, bw = band * 0.62, y = (v) => base - v / mx * (base - top0);
  let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Projeção mensal de 2027">`;
  vals.forEach((v, i) => { const x = left + i * band + (band - bw) / 2, fraco = v < media * 0.95;
    s += `<rect x="${x}" y="${y(v)}" width="${bw}" height="${Math.max(0, base - y(v))}" rx="3" fill="${fraco ? "#2F6FA6" : "#C5C9BC"}"><title>${MES[i]}: ${brl(v)}${metas[i] != null ? " · meta " + brl(metas[i]) : ""}</title></rect>`;
    if (v) s += `<text x="${x + bw / 2}" y="${base - 8}" text-anchor="middle" font-size="11" font-weight="700" fill="${fraco ? "#fff" : "#18241B"}">${mx > 1.08e6 ? (v / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 2 }) : (v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}</text>`;
    if (metas[i] != null) s += `<line x1="${x - 4}" x2="${x + bw + 4}" y1="${y(metas[i])}" y2="${y(metas[i])}" stroke="#00582F" stroke-width="3"><title>Meta de ${MES[i]}: ${brl(metas[i])}</title></line>`;
    s += `<text x="${x + bw / 2}" y="${H - 8}" text-anchor="middle" font-size="12" fill="#57665A">${MC[i]}</text>`; });
  if (media) s += `<line x1="${left}" x2="${W}" y1="${y(media)}" y2="${y(media)}" stroke="#57665A" stroke-dasharray="4 4"/><text x="${W}" y="${y(media) - 5}" text-anchor="end" font-size="11" fill="#57665A">média ${mil(media)}</text>`;
  return s + "</svg>";
}

/* ---------- histórico real × projeção ---------- */
function historico(c, p) {
  const H = c.hist || {}, anos = [...new Set(Object.keys(H).map((k) => k.slice(0, 4)))].sort();
  const cores = { 2024: "#C5C9BC", 2025: "#8A9A8C", 2026: "#2F6FA6" };
  const series = anos.map((a) => ({ nome: a + " real", cor: cores[a] || "#8A9A8C", v: MC.map((_, i) => H[`${a}-${String(i + 1).padStart(2, "0")}`] ?? null), tr: false }));
  series.push({ nome: "2027 projeção", cor: "#00582F", v: p, tr: true });
  const W = 760, Ht = 240, L = 66, R = 12, T = 14, B = Ht - 26, all = series.flatMap((s) => s.v.filter((x) => x != null)), mx = Math.max(1, ...all) * 1.08;
  const x = (i) => L + i * (W - L - R) / 11, y = (v) => B - v / mx * (B - T);
  let g = `<svg viewBox="0 0 ${W} ${Ht}" width="100%" role="img" aria-label="Faturamento real por ano e projeção de 2027">`;
  [0, 0.5, 1].forEach((f) => { const v = mx / 1.08 * f; g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#E3E8DF"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="#57665A">${mil(v)}</text>`; });
  MC.forEach((m, i) => g += `<text x="${x(i)}" y="${Ht - 8}" text-anchor="middle" font-size="12" fill="#57665A">${m}</text>`);
  series.forEach((s) => { let d = "", on = false; s.v.forEach((v, i) => { if (v == null) { on = false; return; } d += (on ? "L" : "M") + x(i).toFixed(1) + " " + y(v).toFixed(1); on = true; });
    g += `<path d="${d}" fill="none" stroke="${s.cor}" stroke-width="2" ${s.tr ? 'stroke-dasharray="6 4"' : ""} stroke-linejoin="round"/>`;
    s.v.forEach((v, i) => { if (v != null) g += `<circle cx="${x(i)}" cy="${y(v)}" r="4" fill="${s.cor}" stroke="#fff" stroke-width="2"><title>${MES[i]} ${s.nome}: ${brl(v)}</title></circle>`; }); });
  g += "</svg>";
  const tot = (s) => s.v.reduce((a, b) => a + (b || 0), 0), n = (s) => s.v.filter((v) => v != null).length;
  const leg = series.map((s) => `<span style="display:inline-flex;align-items:center;gap:6px;margin-right:14px;font-size:.88rem"><i style="width:18px;height:0;border-top:2px ${s.tr ? "dashed" : "solid"} ${s.cor};display:inline-block"></i>${esc(s.nome)} · ${brl(tot(s))}${n(s) < 12 ? ` (${n(s)} meses)` : ""}</span>`).join("");
  return `<section class="card"><h2 style="font-size:1.1rem">Histórico real × projeção 2027</h2><p class="note" style="margin-bottom:6px">Faturamento conciliado de cada mês (passe o mouse nos pontos) comparado com a projeção.</p><div style="margin-bottom:6px">${leg}</div>${g}</section>`;
}

/* ---------- visão geral ---------- */
function geral() {
  S.atual = "geral"; lista();
  const cards = S.clientes.filter((c) => Number(c.base_mensal) > 0).map((c) => { const p = proj(c); return `<div class="mini" data-c="${esc(c.cliente)}"><b>${esc(c.cliente)}</b><span class="note">${esc((SETORES[c.setor] || SETORES.pf).nome)} · ${brl(p.reduce((a, b) => a + b, 0))} em 2027</span>${barras(p, Array(12).fill(null), 120)}</div>`; }).join("");
  const sem = S.clientes.filter((c) => !(Number(c.base_mensal) > 0)).length;
  $("#app").innerHTML = `
  <div class="printhead"><img src="/vitalagroenegocios/logo.png" alt=""><div><b>Planejamento 2027 · Calendário comercial</b><span>Vital Agro &amp; Negócios · CNPJ 54.146.859/0001-32</span></div></div>
  <section class="card"><div class="eyebrow">Visão geral</div><h1>Calendário comercial 2027</h1>
    <p class="muted">O caixa se protege vendendo nos picos e antecipando receita para os vales. Cada data vira campanha com 30 a 45 dias de antecedência. Escolha um cliente à esquerda para ver a projeção, as tendências e editar as metas e campanhas dele.</p>
    <div class="noprint" style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn p" onclick="print()">🖨️ Gerar PDF</button><a class="btn" href="https://claude.ai/artifact/7hn4bBxrrvmyNLjXvdWYXx" target="_blank" rel="noopener">📄 Documento completo</a></div></section>
  <section class="card tbl"><h2 style="font-size:1.1rem;margin-bottom:8px">Datas, efeito no caixa e ação</h2>
    <table><thead><tr><th>Mês</th><th>Data comercial</th><th>Varejo e serviços</th><th>Agro</th><th>Vital</th></tr></thead><tbody>
    ${MES.map((m, i) => `<tr><td><b>${m}</b></td><td>${esc(DATAS[i])}</td><td>${esc(SETORES.confeitaria.camp[i])}</td><td>${esc(SETORES.agro.camp[i])}</td><td>${esc(SETORES.contabil.camp[i])}</td></tr>`).join("")}
    </tbody></table></section>
  <section class="card"><h2 style="font-size:1.1rem;margin-bottom:8px">Tendências 2027 para todos os clientes</h2><div class="trend">${REFORMA.map(([t, d]) => `<div><b>${esc(t)}</b>${esc(d)}</div>`).join("")}</div></section>
  <section class="card"><h2 style="font-size:1.1rem">Clientes com projeção</h2><p class="note" style="margin-bottom:10px">${sem ? sem + " clientes ainda sem faturamento médio informado: abra cada um para preencher." : "Todos os clientes têm base informada."}</p><div class="grid2">${cards || '<p class="note">Nenhum cliente com base ainda.</p>'}</div></section>`;
  $("#app").querySelectorAll(".mini").forEach((d) => d.onclick = () => abrir(d.dataset.c));
}

/* ---------- cliente ---------- */
async function abrir(nome) {
  S.atual = nome; lista();
  const c = S.clientes.find((x) => x.cliente === nome);
  const { data } = await sb.from("plan27_meses").select("*").eq("cliente", nome);
  S.meses = {}; (data || []).forEach((m) => S.meses[m.mes] = m);
  desenhar(c);
}
function desenhar(c) {
  const st = SETORES[c.setor] || SETORES.pf, p = proj(c), metas = p.map((_, i) => S.meses[i + 1] && S.meses[i + 1].meta != null ? Number(S.meses[i + 1].meta) : null);
  const tot = p.reduce((a, b) => a + b, 0), totMeta = p.reduce((a, v, i) => a + (metas[i] != null ? metas[i] : v), 0), media = tot / 12;
  const iMax = p.indexOf(Math.max(...p)), iMin = p.indexOf(Math.min(...p)), fracos = p.map((v, i) => v < media * 0.95 ? MC[i] : null).filter(Boolean);
  const idn = idxDe(c), w = pesoProprio(c), ro = S.ro;
  const curva = w ? `Curva combinando o histórico real do cliente (${Math.round(w * 100)}%) com a referência do setor.` : st.hist ? "Curva calculada com o histórico real da Vital (2025–2026)." : nHist(c) ? "Histórico ainda curto (menos de 12 meses): curva de referência do setor." : "Curva de referência do setor.";
  $("#app").innerHTML = `
  <div class="printhead"><img src="/vitalagroenegocios/logo.png" alt=""><div><b>Planejamento 2027 · ${esc(c.cliente)}</b><span>Vital Agro &amp; Negócios · CNPJ 54.146.859/0001-32</span></div></div>
  <section class="card"><div class="eyebrow">${esc(st.nome)}</div><h1>${esc(ro && c.empresa ? c.empresa : c.cliente)}</h1>
    <p class="muted" style="margin:6px 0 12px">Picos: ${esc(st.picos)}. Vales: ${esc(st.vales)}.</p>
    ${ro ? `<div class="noprint" style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn p" onclick="print()">🖨️ Gerar PDF</button></div>` : ""}
    <div class="form noprint" ${ro ? "hidden" : ""}>
      <label>Setor<select id="fSetor">${Object.keys(SETORES).map((k) => `<option value="${k}" ${k === c.setor ? "selected" : ""}>${esc(SETORES[k].nome)}</option>`).join("")}</select></label>
      <label>Faturamento médio mensal (R$)<input id="fBase" type="number" min="0" step="100" value="${c.base_mensal ?? ""}" placeholder="ex.: 25000"></label>
      <label>Crescimento previsto 2027 (%)<input id="fCres" type="number" step="1" value="${c.crescimento ?? 10}"></label>
      <button class="btn p" id="fSalva">Salvar</button><button class="btn" onclick="print()">🖨️ Gerar PDF</button><span class="salvo" id="fOk"></span>
    </div>
    ${c.fonte ? `<p class="note" style="margin-top:8px">📊 Base: ${brl(c.base_mensal)} por mês · ${esc(c.fonte)}${/meta 2027 usa/.test(c.fonte) ? "" : ` · crescimento previsto ${esc(c.crescimento)}%`}.</p>` : ""}
    ${c.obs ? `<p class="note" style="margin-top:8px">${esc(c.obs)}</p>` : ""}
  </section>
  <section class="kpis">
    <div class="kpi"><div class="ic">💰</div><div class="v">${tot ? brl(tot) : "–"}</div><div class="l">Faturamento projetado 2027</div></div>
    <div class="kpi"><div class="ic">🎯</div><div class="v">${tot ? brl(totMeta) : "–"}</div><div class="l">Com as metas ajustadas</div></div>
    <div class="kpi"><div class="ic">📈</div><div class="v">${MES[iMax]}</div><div class="l">Mês mais forte${tot ? " · " + mil(p[iMax]) : ""}</div></div>
    <div class="kpi"><div class="ic">📉</div><div class="v">${MES[iMin]}</div><div class="l">Mês mais fraco${tot ? " · " + mil(p[iMin]) : ""}</div></div>
    <div class="kpi"><div class="ic">🛟</div><div class="v">${fracos.length}</div><div class="l">Meses que pedem campanha de caixa${fracos.length ? ": " + fracos.join(", ") : ""}</div></div>
  </section>
  <section class="card"><h2 style="font-size:1.1rem">Projeção mês a mês</h2><p class="note" style="margin-bottom:6px">Em azul, os meses mais de 5% abaixo da média. O traço verde é a meta ajustada. ${curva} ${tot ? (Math.max(...p) * 1.08 > 1.08e6 ? "Valores nas barras em R$ milhões." : "Valores nas barras em R$ mil.") : ""}</p>
    ${tot ? barras(p, metas) : `<p class="note">${ro ? "A Vital está preparando a base do seu faturamento." : "Informe o faturamento médio mensal para calcular a projeção."}</p>`}</section>
  ${nHist(c) ? historico(c, p) : ""}
  <section class="card"><h2 style="font-size:1.1rem;margin-bottom:8px">Tendências 2027</h2><div class="trend">${st.tend.concat(REFORMA.slice(0, 2)).map(([t, d]) => `<div><b>${esc(t)}</b>${esc(d)}</div>`).join("")}</div></section>
  <section class="card tbl"><h2 style="font-size:1.1rem;margin-bottom:4px">Plano de ação 2027</h2><p class="note noprint" style="margin-bottom:8px">${ro ? "Metas e campanhas combinadas com a Vital. Para ajustar, fale com a sua consultora." : "Edite direto na tabela: tudo é salvo sozinho."}</p>
    <table><thead><tr><th style="width:92px">Mês</th><th style="width:60px">Índice</th><th style="width:100px">Projeção</th><th style="width:120px">Meta (R$)</th><th>Campanha</th><th>Ação / responsável</th><th style="width:150px">Status</th></tr></thead><tbody>
    ${MES.map((m, i) => { const r = S.meses[i + 1] || {}; const fr = p[i] < media * 0.95, fo = p[i] > media * 1.05;
      return `<tr class="${fr ? "fraco" : fo ? "forte" : ""}" data-m="${i + 1}"><td><b>${m}</b><div class="note">${esc(DATAS[i])}</div></td><td class="num">${idn[i].toLocaleString("pt-BR", { maximumFractionDigits: 2 })}</td><td class="num">${tot ? brl(p[i]) : "–"}</td>
        <td><input type="number" min="0" step="100" data-f="meta" value="${r.meta ?? ""}" placeholder="${tot ? p[i] : ""}"></td>
        <td><textarea data-f="campanha" rows="2" placeholder="${esc(st.camp[i])}">${esc(r.campanha ?? st.camp[i])}</textarea></td>
        <td><textarea data-f="acao" rows="2" placeholder="O que fazer e quem faz">${esc([r.acao, r.responsavel].filter(Boolean).join(" · "))}</textarea></td>
        <td><select data-f="status">${["planejado", "em andamento", "feito", "cancelado"].map((s) => `<option ${s === (r.status || "planejado") ? "selected" : ""}>${s}</option>`).join("")}</select></td></tr>`; }).join("")}
    </tbody></table></section>`;
  if (ro) $("#app").querySelectorAll("tr[data-m] [data-f]").forEach((el) => { el.disabled = true; el.placeholder = ""; if (el.tagName === "TEXTAREA") el.style.resize = "none"; });
  $("#app").querySelectorAll("textarea").forEach((t) => { const fit = () => { t.style.height = "auto"; t.style.height = (t.scrollHeight + 2) + "px"; }; fit(); t.addEventListener("input", fit); });
  if (ro) return;
  $("#fSalva").onclick = async () => {
    const up = { cliente: c.cliente, setor: $("#fSetor").value, base_mensal: $("#fBase").value === "" ? null : Number($("#fBase").value), crescimento: Number($("#fCres").value || 0), atualizado_em: new Date().toISOString() };
    const { error } = await sb.from("plan27_clientes").update(up).eq("cliente", c.cliente);
    if (error) return toast("Não foi possível salvar: " + error.message);
    Object.assign(c, up); toast("Salvo."); desenhar(c); lista();
  };
  $("#fSetor").onchange = () => { c.setor = $("#fSetor").value; desenhar(c); };
  $("#app").querySelectorAll("tr[data-m] [data-f]").forEach((el) => el.addEventListener("change", async () => {
    const tr = el.closest("tr"), mes = Number(tr.dataset.m), get = (f) => tr.querySelector(`[data-f="${f}"]`).value;
    const row = { cliente: c.cliente, mes, meta: get("meta") === "" ? null : Number(get("meta")), campanha: get("campanha") || null, acao: get("acao") || null, responsavel: null, status: get("status"), atualizado_em: new Date().toISOString() };
    const { error } = await sb.from("plan27_meses").upsert(row);
    if (error) return toast("Não foi possível salvar: " + error.message);
    S.meses[mes] = row; toast(`${MES[mes - 1]} salvo.`);
    if (el.dataset.f === "meta") desenhar(c);
  }));
}

/* ---------- entrada ---------- */
async function iniciar() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) { location.href = "/vitalagroenegocios/cliente/?volta=/vitalagroenegocios/planejamento/"; return; }
  const { data: perf } = await sb.from("perfis").select("papel").eq("user_id", session.user.id).maybeSingle();
  const equipe = !!perf && (perf.papel === "admin" || perf.papel === "equipe");
  const { data, error } = await sb.from("plan27_clientes").select("*").order("cliente");
  if (error) { $("#app").innerHTML = `<div class="card">Erro ao carregar: ${esc(error.message)}</div>`; return; }
  S.clientes = data || [];
  if (!equipe) {
    /* cliente: a RLS só devolve a(s) própria(s) empresa(s); sem visão geral nem edição */
    S.ro = true; document.querySelector(".brandtxt span").textContent = "Projeção, sazonalidade e campanhas da sua empresa";
    if (!S.clientes.length) { $("#side").hidden = true; $("#app").innerHTML = `<div class="card"><h2>Planejamento 2027</h2><p class="muted">Seu planejamento ainda está sendo preparado pela Vital. Assim que estiver pronto, ele aparece aqui.</p><p><a class="btn" href="/vitalagroenegocios/cliente/">Voltar</a></p></div>`; return; }
    if (S.clientes.length === 1) { $("#side").hidden = true; document.querySelector(".lay").style.gridTemplateColumns = "minmax(0,1fr)"; }
    else { $("#busca").hidden = true; }
    abrir(S.clientes[0].cliente); return;
  }
  $("#busca").oninput = lista;
  const alvo = decodeURIComponent((location.hash || "").slice(1));
  if (alvo && S.clientes.some((c) => c.cliente === alvo)) abrir(alvo); else geral();
}
iniciar();
})();
