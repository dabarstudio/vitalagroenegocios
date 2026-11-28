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

/* Setores: o que move o caixa de cada negócio.
   idx = curva de referência de entradas de caixa (1 = mês médio, Centro-Oeste)
   motor = como a receita se forma · cal = o que move o caixa em cada mês
   fatores = [grupo, fator, indicador a monitorar, efeito no caixa]
   camp = estratégia de caixa do mês */
const SETORES = {
  agro: { nome: "Produtor rural · grãos (soja e milho)", idx: [0.6, 1.25, 1.65, 1.45, 1.15, 0.9, 1.05, 1.15, 0.85, 0.6, 0.6, 0.75],
    motor: "A receita entra em poucas janelas: soja colhida de janeiro a março e vendida até maio; milho safrinha colhido de junho a agosto. De setembro a dezembro o caixa só sai (plantio). O resultado do ano é decidido por clima, produtividade, preço em Chicago, dólar e prêmio de porto.",
    picos: "Fevereiro a maio (soja) e julho a agosto (milho safrinha)", vales: "Setembro a janeiro (plantio e desenvolvimento da lavoura)",
    cal: ["Lavoura em enchimento de grãos; veranico de janeiro define a produtividade da soja", "Início da colheita da soja; frete e armazém disputados", "Pico da colheita e da venda de soja; plantio do milho safrinha na janela", "Venda da soja e quitação de custeio e CPR", "Fim da venda da soja; definir travas do milho", "Começo da colheita do milho; Plano Safra anunciado no fim do mês", "Colheita e venda do milho; liberação do custeio da nova safra", "Fim do milho; compra de insumos com o custeio liberado", "Vazio sanitário até o fim do mês; preparo do solo; caixa só sai", "Plantio da soja com a volta das chuvas", "Plantio e tratos; pagamento de insumos e parcelas", "Lavoura em desenvolvimento; fechar o livro caixa e o IR"],
    fatores: [
      ["Clima", "Regime de chuvas e fenômeno El Niño/La Niña", "Boletins do INMET e da NOAA; atraso das chuvas em setembro e outubro", "Atraso no plantio da soja aperta a janela do milho safrinha e reduz a 2ª receita do ano"],
      ["Clima", "Veranico e geada", "Dias sem chuva em janeiro e fevereiro; frio em junho e julho", "Quebra de produtividade (sacas por hectare) com o custo já pago"],
      ["Produção", "Produtividade e custo por saca", "sc/ha colhidas × ponto de equilíbrio do painel", "Define se a safra paga o custeio, o arrendamento e as parcelas"],
      ["Mercado", "Preço da soja e do milho", "Bolsa de Chicago (CBOT), prêmio de porto e preço local (Cepea)", "Variação de R$ 10/sc muda a receita em milhões em uma fazenda grande"],
      ["Mercado", "Dólar", "Câmbio R$/US$", "Dólar alto aumenta a receita da soja, mas encarece fertilizante e defensivo"],
      ["Geopolítica", "Demanda da China e guerra comercial EUA × China", "Compras chinesas e tarifas sobre a soja americana", "Tarifas contra os EUA elevam o prêmio da soja brasileira; acordos derrubam"],
      ["Geopolítica", "Fertilizantes e petróleo", "Preço do potássio e da ureia (Rússia, Belarus, Oriente Médio) e do diesel", "Custo da próxima safra sobe antes da receita; compra antecipada protege"],
      ["Crédito", "Plano Safra, Selic e crédito rural", "Taxas e volume do Plano Safra (julho) e da Selic", "Custeio caro ou escasso força CPR e venda antecipada com desconto"],
      ["Logística", "Frete e armazenagem", "Frete por tonelada na colheita; capacidade do armazém", "Frete alto na colheita derruba o preço líquido; armazenar permite vender melhor"],
      ["Tributário", "Reforma tributária e CNPJ do produtor", "Faturamento acima de R$ 3,6 milhões; venda a contribuintes", "Produtor pode optar por ser contribuinte do IBS/CBS para gerar crédito ao comprador"]],
    tend: [["Venda escalonada", "Vender em 3 a 4 lotes com travas (CBOT + dólar) reduz o risco de vender tudo no pior preço."], ["Custo por saca", "Gestão por talhão: saber o ponto de equilíbrio em sc/ha antes de plantar."], ["Agro na reforma", "Insumos e produtos agropecuários com redução de 60% e crédito presumido para quem vende a contribuintes."]],
    camp: ["Projetar a colheita × compromissos de fevereiro a maio", "Escalonar a venda da soja e fixar parte do preço", "Pico de recebimento: quitar o caro primeiro e montar a reserva do plantio", "Quitar custeio e CPR; renegociar o que não fechar", "Definir travas do milho e o orçamento da próxima safra", "Plano Safra: preparar o cadastro e o projeto de custeio", "Vender o milho em lotes; contratar o custeio", "Comprar insumos com o custeio liberado (à vista com desconto)", "Plantio: controle semanal do caixa e das parcelas", "Acompanhar plantio e chuvas; revisar a projeção", "ITR e LCDPR em dia; fechar o livro caixa", "Planejamento 2028 e reserva para janeiro"] },
  agro_leite: { nome: "Produtor rural · leite", idx: [0.95, 0.92, 0.93, 0.95, 1.02, 1.07, 1.1, 1.1, 1.07, 1.0, 0.95, 0.94],
    motor: "Receita mensal paga pelo laticínio (volume × preço por litro). Na seca (maio a outubro) o volume cai e o preço sobe; nas águas (novembro a abril) o volume sobe e o preço cai. O custo da comida do rebanho é o que decide a margem.",
    picos: "Junho a setembro (entressafra: preço do litro mais alto)", vales: "Janeiro a abril (safra das águas: preço mais baixo)",
    cal: ["Safra das águas: muito leite e preço em queda", "Preço do litro no piso do ano; pasto bom", "Fim das águas: planejar a silagem e o estoque de comida", "Transição para a seca; ensilagem", "Início da entressafra; preço começa a subir", "Seca: volume cai e preço sobe; custo com concentrado sobe", "Pico do preço do leite", "Preço alto; vender descarte com arroba firme", "Fim da seca; pasto fraco, custo alto", "Volta das chuvas; volume se recupera", "Preço começa a cair com a safra", "Safra das águas; 13º dos funcionários"],
    fatores: [
      ["Clima", "Estiagem e qualidade do pasto", "Chuva acumulada e estoque de silagem", "Seca longa derruba o volume e aumenta a compra de concentrado"],
      ["Produção", "Litros por vaca e % de vacas em lactação", "Produção diária e intervalo entre partos", "Mais vacas secas no mesmo mês derrubam a receita por meses"],
      ["Mercado", "Preço do litro pago pelo laticínio", "Conseleite e Cepea; bonificação por qualidade (CCS, CBT, sólidos)", "Cada R$ 0,10 por litro muda a receita em 3% a 5%"],
      ["Mercado", "Milho e farelo de soja", "Preço do milho e do farelo (Cepea)", "São o maior custo do leite; travar a compra protege a margem"],
      ["Geopolítica", "Importação de leite em pó do Mercosul", "Importações da Argentina e do Uruguai", "Importação alta segura o preço pago ao produtor"],
      ["Sanidade", "Mastite, brucelose e tuberculose", "CCS do tanque e exames do rebanho", "Leite descartado e perda de bonificação"],
      ["Crédito", "Pronaf e Pronamp para o leite", "Taxas do Plano Safra", "Financia silagem, ordenha e genética"]],
    tend: [["Qualidade paga", "Laticínios pagam mais por sólidos e baixa CCS: bonificação vira margem."], ["Comida no planejamento", "Silagem feita nas águas é o seguro do caixa da seca."], ["Leite na reforma", "Leite está na cesta básica com alíquota zero de IBS/CBS."]],
    camp: ["Negociar bonificação por qualidade com o laticínio", "Fechar o orçamento de silagem e concentrado", "Plantar ou contratar a silagem", "Ensilar e comprar concentrado com preço baixo", "Ajustar a dieta para a seca", "Controle semanal do custo por litro", "Aproveitar o preço alto: vender descarte e novilhas", "Manter as vacas em lactação com dieta de seca", "Planejar os partos para a entressafra do próximo ano", "Recuperar o pasto e reduzir o concentrado", "Reserva para o 13º e para o período de preço baixo", "Planejamento 2028 do rebanho"] },
  agro_corte: { nome: "Produtor rural · pecuária de corte", idx: [0.7, 0.7, 0.8, 0.95, 1.1, 1.15, 1.1, 1.1, 1.2, 1.3, 1.1, 0.8],
    motor: "A receita vem da venda de bezerros (desmama, de abril a junho) e de bois gordos (na seca, de julho a novembro, quando a arroba sobe). Entre uma venda e outra o caixa só sai. O preço da arroba segue o ciclo pecuário e a exportação.",
    picos: "Maio a junho (bezerros) e setembro a novembro (boi gordo na entressafra)", vales: "Dezembro a março",
    cal: ["Águas: engorda a pasto; caixa só sai", "Engorda a pasto; vacinação e mineral", "Fim das águas: decidir quem vai para o confinamento", "Desmama e venda de bezerros", "Venda de bezerros; vacinação contra a aftosa (se exigida)", "Seca: entrada no confinamento ou na semiconfinação", "Arroba em alta na entressafra", "Venda de boi gordo do confinamento", "Venda de boi gordo; preço da arroba no ponto alto do ano", "Fim da entressafra; vendas e estação de monta", "Volta das chuvas; compra de reposição", "Águas: arroba em queda; 13º"],
    fatores: [
      ["Clima", "Seca e capacidade do pasto", "Chuva e lotação (UA/ha)", "Seca longa obriga a vender mais cedo e mais barato ou a gastar com ração"],
      ["Mercado", "Preço da arroba e da reposição", "Indicador do boi (Cepea/B3) e relação de troca boi × bezerro", "Fase do ciclo: retenção de fêmeas sobe a arroba; descarte derruba"],
      ["Geopolítica", "Exportação de carne (China, EUA, Oriente Médio)", "Habilitação de frigoríficos e tarifas", "Embargo ou tarifa derruba a arroba em dias"],
      ["Mercado", "Milho e farelo para o confinamento", "Preço do milho (Cepea)", "Define se o confinamento dá lucro"],
      ["Sanidade", "Status sanitário (aftosa, vaca louca)", "Comunicados do MAPA", "Caso atípico suspende exportação e derruba o preço"],
      ["Crédito", "Crédito para retenção e reposição", "Plano Safra e Selic", "Financia a compra de bezerros e matrizes"]],
    tend: [["Ciclo pecuário", "Fases de retenção de matrizes encarecem a reposição e sobem a arroba: rever o momento de vender e comprar."], ["Rastreabilidade", "Exigências de rastreio e de desmatamento zero abrem mercados com prêmio."], ["Venda futura", "Contratos a termo com frigoríficos e B3 protegem a arroba da venda principal."]],
    camp: ["Projeção de vendas e compromissos do ano", "Vacinação e controle do custo por cabeça", "Decidir o confinamento com o preço do milho", "Vender bezerros em lote", "Fechar a venda de bezerros e repor matrizes", "Travar parte da arroba do confinamento", "Acompanhar o custo diário do confinamento", "Vender boi gordo no preço alto", "Vender o restante na entressafra", "Comprar reposição com o caixa da venda", "Reserva para dezembro a março", "Planejamento 2028 do rebanho"] },
  servicos_agro: { nome: "Oficina e peças para caminhões e máquinas", idx: [1.05, 1.12, 1.12, 1.05, 1.0, 0.98, 0.98, 1.02, 1.05, 0.98, 0.85, 0.8],
    motor: "A receita acompanha o quanto as máquinas e os caminhões da região rodam: colheita da soja, safrinha, plantio e o frete de grãos nas rodovias. Peças e óleo têm margem diferente da mão de obra.",
    picos: "Fevereiro a março (colheita e frete da soja) e agosto a setembro (preparo do plantio)", vales: "Novembro e dezembro",
    cal: ["Revisão das colheitadeiras e dos caminhões antes da safra", "Colheita: socorro e frete de grãos no pico", "Pico do frete da soja", "Revisão pós-colheita", "Frete do fim da soja", "Safrinha: máquinas e caminhões no campo", "Colheita do milho e frete", "Revisão pré-plantio das plantadeiras e pulverizadores", "Plantio: socorro rápido", "Fim do plantio", "Chuvas: movimento cai", "Férias coletivas e 13º"],
    fatores: [
      ["Produção", "Área plantada e tamanho da safra na região", "Estimativas da Conab para GO e DF", "Safra grande roda mais máquina e caminhão"],
      ["Mercado", "Preço do diesel", "Preço da Petrobras e do petróleo", "Diesel caro reduz frete e adia manutenção"],
      ["Geopolítica", "Peças importadas e câmbio", "Dólar e prazos de entrega", "Dólar alto encarece peça e estoque"],
      ["Crédito", "Capital de giro do cliente", "Inadimplência e prazo médio de recebimento", "Produtor sem caixa pede prazo"],
      ["Logística", "Movimento na rodovia", "Fluxo de caminhões no frete de grãos", "Mais frete, mais socorro e manutenção"]],
    tend: [["Contrato de manutenção", "Contratos de preventiva para frotas dão receita fixa nos meses fracos."], ["Margem por linha", "Separar peças, óleo e mão de obra no plano de contas para saber onde está o lucro."], ["Agro na reforma", "Serviços e insumos ao produtor com redução de 60%: rever o preço com crédito."]],
    camp: ["Pacote de revisão pré-colheita com agenda", "Plantão de colheita e socorro 24h", "Estoque de peças de giro rápido", "Revisão pós-colheita com desconto à vista", "Contratos de preventiva para frotas", "Atendimento de safrinha", "Socorro no frete do milho", "Pacote de revisão pré-plantio", "Plantão de plantio", "Cobrança das vendas a prazo do semestre", "Campanha de óleo e filtros; antecipar recebíveis só se for barato", "Contratos de 2028 com pagamento antecipado"] },
  aph: { nome: "Atendimento pré-hospitalar, eventos e saúde", idx: [0.65, 0.7, 0.95, 1.05, 1.05, 1.0, 0.85, 1.0, 1.1, 1.15, 1.15, 1.35],
    motor: "Duas lógicas de caixa. Eventos e brigada seguem o calendário de shows, congressos e esportes e a estação seca do DF. Postos fixos em hospitais, home care e área protegida são contratos recorrentes, mas pagos com prazo, medição e glosa.",
    picos: "Março a junho (congressos e eventos) e setembro a dezembro (shows, festivais e fim de ano)", vales: "Janeiro, fevereiro e julho (férias e recesso)",
    cal: ["Férias e recesso: poucos eventos; contratos fixos sustentam o caixa", "Carnaval: blocos e festas; volta das aulas", "Retomada de congressos e eventos corporativos", "Congressos e feiras; seca começa no DF", "Seca: shows e eventos ao ar livre; congressos", "Festas juninas e eventos esportivos", "Recesso parlamentar e férias escolares: agenda cai", "Volta do Congresso; eventos e feiras", "Shows e festivais na seca", "Pico de eventos corporativos e shows", "Formaturas, confraternizações e eventos de fim de ano", "Réveillon e festas: maior mês de eventos; 13º"],
    fatores: [
      ["Mercado", "Calendário de eventos de Brasília e do DF", "Agenda dos centros de convenções, da arena e das produtoras", "Cada grande evento fechado com antecedência vira caixa previsível"],
      ["Clima", "Chuvas de outubro a março", "Previsão do tempo e eventos ao ar livre", "Chuva cancela ou reduz eventos abertos"],
      ["Regulatório", "Exigência do Corpo de Bombeiros de brigada e de atendimento em eventos", "Instruções técnicas do CBMDF e alvarás", "Norma mais rígida aumenta a demanda; fiscalização fraca reduz"],
      ["Clientes", "Concentração em poucos contratantes", "% da receita do maior cliente", "Perder ou atrasar um cliente grande derruba o mês"],
      ["Saúde suplementar", "Prazos e glosas de hospitais e operadoras", "Prazo médio de recebimento e % de glosa", "Contrato bom com pagamento irregular parece sazonalidade"],
      ["Política", "Ano eleitoral e agenda do governo", "Calendário do Congresso e de órgãos públicos", "Eventos institucionais sobem em anos de eleição e caem no recesso"],
      ["Custo", "Escala de equipes, combustível e plantões", "Custo por evento e por plantão", "Escala mal dimensionada consome a margem do evento"]],
    tend: [["Contratos anuais", "Converter produtoras e espaços em contratos anuais com tabela por evento e sinal na confirmação."], ["Recorrência", "Área protegida, posto fixo e home care dão base fixa: meta de % da receita recorrente."], ["Saúde na reforma", "Serviços de saúde com redução de 60% no IBS/CBS: rever preço e contratos."]],
    camp: ["Fechar a agenda de eventos do 1º semestre com sinal", "Carnaval: brigada e APH com pagamento antecipado", "Renovar contratos de posto fixo com reajuste", "Proposta anual para produtoras e centros de convenções", "Campanha de área protegida para empresas e condomínios", "Cobrar medições e glosas do semestre", "Recesso: reforçar a carteira de contratos fixos", "Fechar a agenda do 2º semestre com sinal", "Plantões extras e preço de alta temporada", "Propostas de réveillon e eventos de fim de ano", "Confirmar eventos de dezembro com 50% antecipado", "Reajuste anual e planejamento 2028"] },
  climatizacao: { nome: "Climatização e refrigeração (instalação e manutenção)", idx: [1.1, 1.05, 1.0, 0.9, 0.8, 0.75, 0.8, 0.95, 1.25, 1.3, 1.1, 1.0],
    motor: "Manutenção (contratos e chamados) é a base; instalação depende de obras e do calor. No DF e em GO a demanda explode no fim da seca (setembro e outubro, calor e ar seco) e cai no frio de junho e julho.",
    picos: "Setembro a novembro (calor e fim da seca)", vales: "Maio a julho (frio)",
    cal: ["Calor das águas: chamados e instalações", "Calor: manutenção corretiva", "Fim do verão: contratos de PMOC do ano", "Temperatura cai: preventiva", "Frio: demanda baixa; vender preventiva", "Frio: menor mês; obras e projetos", "Frio e ar seco: limpeza e higienização", "Pré-calor: vender instalações", "Calor forte: pico de chamados e instalações", "Pico do calor no DF", "Calor e chuvas: instalações", "Obras de fim de ano e 13º"],
    fatores: [
      ["Clima", "Ondas de calor e duração da seca", "Temperatura máxima e umidade no DF/GO", "Calor fora de época gera pico de chamados"],
      ["Regulatório", "PMOC obrigatório (Lei 13.589/2018)", "Contratos de manutenção de prédios e empresas", "Obrigatoriedade transforma manutenção em receita recorrente"],
      ["Mercado", "Preço dos equipamentos e do gás refrigerante", "Dólar e preço de compressores e do gás", "Equipamento caro adia instalação; manutenção cresce"],
      ["Mercado", "Construção civil e reformas", "Lançamentos e entregas de obras", "Obra nova gera instalação"],
      ["Custo", "Energia e bandeiras tarifárias", "Bandeira tarifária da Aneel", "Energia cara puxa troca por inverter"]],
    tend: [["PMOC mensal", "Converter manutenção em mensalidade fixa por contrato reduz a oscilação do caixa."], ["Inverter e eficiência", "Troca de equipamentos antigos por inverter é venda consultiva com economia de energia."], ["Reforma tributária", "Serviços passam ao IBS/CBS: rever preço e o crédito do cliente empresa."]],
    camp: ["Cobrar contratos do ano; renovar PMOC", "Atendimento de chamados com prazo", "Fechar contratos de PMOC com empresas", "Campanha de preventiva antes do frio", "Higienização com pagamento à vista", "Projetos e orçamentos de obras", "Promoção de limpeza para residências", "Pré-venda de instalações com sinal", "Plantão de calor com preço de alta temporada", "Pico: agenda cheia com sinal", "Instalações de fim de ano", "Reajuste dos contratos e planejamento 2028"] },
  provedor: { nome: "Provedor de internet e tecnologia", idx: [1.0, 0.98, 0.98, 0.99, 1.0, 1.0, 1.02, 1.0, 1.0, 1.0, 1.01, 1.02],
    motor: "Receita de assinatura mensal: clientes ativos × ticket médio. Quase não há sazonalidade; o caixa depende de crescer a base, reduzir cancelamentos e cobrar em dia.",
    picos: "Férias (julho e dezembro) com upgrades", vales: "Pouca sazonalidade; o risco é o cancelamento",
    cal: ["Mudanças e volta às aulas: novas instalações", "Chuvas e raios: manutenção da rede", "Chuvas: rompimentos e chamados", "Fim das chuvas", "Período estável: expansão da rede", "Férias e home office: upgrades", "Férias: pico de uso", "Cobrança e inadimplência", "Seca: obras de expansão", "Volta das chuvas: manutenção preventiva", "Black Friday de planos e 13º do cliente", "Fim de ano: upgrades e fidelidade"],
    fatores: [
      ["Mercado", "Concorrência e preço dos planos", "Planos dos concorrentes na região", "Guerra de preço reduz o ticket"],
      ["Clientes", "Cancelamento (churn) e inadimplência", "% de cancelamentos e de atraso por mês", "1% a mais de churn reduz 12% da receita em um ano"],
      ["Clima", "Chuvas e descargas elétricas", "Chamados por mês de outubro a março", "Aumenta o custo de manutenção e o risco de cancelamento"],
      ["Geopolítica", "Equipamentos importados (fibra, ONU, roteadores)", "Dólar", "Encarece a expansão e o estoque"],
      ["Regulatório", "Anatel e uso de postes", "Regras de compartilhamento de postes e taxas", "Custo de aluguel de poste e regularização"],
      ["Tributário", "Telecom na CBS", "Alíquota cheia do IBS/CBS", "Reprecificar planos e aproveitar créditos de equipamentos"]],
    tend: [["Telecom na CBS", "Telecomunicações ficam com alíquota cheia de IBS/CBS. Rever preço dos planos e créditos."], ["Churn", "Reter clientes vale mais que promoção: régua de cobrança e atendimento rápido."], ["Combos", "TV, telefone e streaming sobem o ticket médio."]],
    camp: ["Planos para estudantes e mudanças", "Retenção: contato com quem pediu cancelamento", "Plantão de chuvas e SLA de atendimento", "Indicação premiada", "Expansão para novos bairros", "Upgrade de velocidade nas férias", "Plano anual com desconto à vista", "Régua de cobrança e inadimplência", "Pesquisa de satisfação (NPS)", "Manutenção preventiva da rede", "Black Friday: instalação grátis e plano anual", "Fidelidade de 12 meses e reajuste"] },
  automacao: { nome: "Automação comercial e software para varejo", idx: [0.95, 0.9, 0.95, 0.95, 1.0, 1.05, 0.95, 1.0, 1.0, 1.05, 1.1, 1.1],
    motor: "Três motores: contratos mensais de sistema (base recorrente), venda de equipamentos e serviços avulsos (projetos), e certificados digitais (renovação anual). O varejo compra antes do fim de ano e quando a lei fiscal muda.",
    picos: "Outubro a dezembro (varejo se prepara para o fim de ano) e mudanças da legislação fiscal", vales: "Fevereiro e julho",
    cal: ["Varejo fecha o ano; novas regras fiscais entram em vigor", "Varejo sem caixa: menor mês", "Abertura de empresas: certificado e sistema", "IRPF e obrigações: certificados digitais", "Projetos de infraestrutura", "Meio do ano: atualização de sistemas", "Férias: atendimento de suporte", "Preparação do 2º semestre", "Varejo prepara Black Friday: PDV e balança", "Compras de equipamentos para o fim de ano", "Black Friday: suporte e venda de PDV", "Natal: suporte; renovação dos contratos"],
    fatores: [
      ["Regulatório", "Reforma tributária nos documentos fiscais", "Novos campos de IBS/CBS na NF-e e NFC-e e o início da CBS em 2027", "Todo varejista precisa atualizar o sistema: demanda de projetos"],
      ["Regulatório", "Certificado digital", "Vencimentos dos certificados da carteira", "Receita previsível de renovação"],
      ["Mercado", "Saúde do varejo local", "Vendas do comércio (IBGE) e abertura de lojas", "Varejo fraco adia compra de equipamento"],
      ["Mercado", "Equipamentos importados", "Dólar e preço de impressoras e PDV", "Margem do equipamento muda com o câmbio"],
      ["Clientes", "Base recorrente", "Número de contratos ativos e cancelamentos", "Contrato recorrente paga o custo fixo"]],
    tend: [["Reforma tributária", "2026 e 2027 obrigam todo varejista a atualizar notas e cadastros: vender projeto de adequação."], ["Recorrência", "Aumentar a % da receita em contratos mensais."], ["Split payment", "O recolhimento automático do imposto na venda muda o caixa do varejista: oportunidade de consultoria."]],
    camp: ["Régua de renovação dos certificados do ano", "Contratos anuais com desconto à vista", "Pacote de abertura de empresa (certificado e sistema)", "Campanha de certificados para o IRPF", "Projeto de adequação à reforma tributária", "Revisão de contratos e reajuste", "Suporte e venda de upgrade", "Diagnóstico gratuito do PDV", "Pré-venda de equipamentos para a Black Friday", "Entrega e instalação de PDV", "Suporte de Black Friday com plantão", "Renovação dos contratos de 2028"] },
  confeitaria: { nome: "Confeitaria e alimentação", idx: [0.8, 0.85, 0.9, 1.45, 1.25, 1.1, 0.85, 0.85, 0.85, 0.95, 1.0, 1.55],
    motor: "Venda no balcão e por encomenda puxada pelas datas comemorativas. A margem depende de insumos voláteis (cacau, leite, ovos, açúcar, manteiga) e do calor, que reduz o consumo de chocolate.",
    picos: "Páscoa, Dia das Mães e Natal", vales: "Janeiro, julho a setembro",
    cal: ["Férias: movimento fraco", "Carnaval; pré-venda de Páscoa", "Pré-venda de Páscoa; compra de chocolate", "Páscoa", "Dia das Mães e casamentos", "Namorados e festas juninas", "Férias: festas infantis", "Dia dos Pais", "Movimento fraco: cardápio novo", "Dia das Crianças; pré-venda de Natal", "Pré-venda de panetones e encomendas", "Natal e encomendas corporativas"],
    fatores: [
      ["Mercado", "Preço do cacau e do chocolate", "Preço do cacau (bolsa de Nova York) e tabela do fornecedor", "Define a margem da Páscoa e do Natal"],
      ["Mercado", "Leite, manteiga e creme de leite", "Preço do leite na entressafra (maio a outubro)", "Insumos lácteos sobem na seca"],
      ["Mercado", "Ovos e açúcar", "Preço do ovo e do açúcar (Cepea)", "Pressão no CMV das receitas básicas"],
      ["Clima", "Calor", "Temperatura", "Calor reduz venda de chocolate e aumenta perda"],
      ["Renda", "Renda e 13º do consumidor", "Datas de pagamento e 13º", "Datas de pagamento concentram as vendas"]],
    tend: [["Cesta básica", "Vários insumos têm alíquota reduzida ou zero de IBS/CBS: revisar custo e preço."], ["Encomenda antecipada", "Pré-venda com sinal financia a compra de insumos das datas."], ["Ficha técnica", "Atualizar CMV e markup todo mês com os insumos voláteis."]],
    camp: ["Liquidar estoque de Natal; bolos de aniversário", "Abrir pré-venda de Páscoa com sinal de 50%", "Comprar chocolate com o sinal da pré-venda", "Páscoa: ovos e kits corporativos", "Dia das Mães e casamentos", "Namorados e festa junina", "Festas infantis de férias", "Dia dos Pais", "Cardápio de primavera e reativação de clientes", "Dia das Crianças e pré-venda de Natal", "Pré-venda de panetones com sinal", "Natal: cestas e encomendas corporativas"] },
  alimentos: { nome: "Açougue, churrascaria e varejo de alimentos", idx: [0.9, 1.05, 0.9, 0.95, 1.0, 1.05, 0.95, 0.95, 0.95, 0.95, 1.05, 1.3],
    motor: "Venda diária concentrada nos fins de semana e nos dias de pagamento. A margem depende do preço da arroba do boi e da troca do consumidor por frango e porco quando a carne sobe.",
    picos: "Carnaval, festas juninas, feriados e dezembro", vales: "Janeiro, março e fim de mês",
    cal: ["Contas de início de ano: consumo cai", "Carnaval: churrasco", "Fim do mês pesa; Quaresma", "Semana Santa: peixe", "Arroba em alta na entressafra começa", "Festas juninas", "Férias", "Dia dos Pais", "Arroba no ponto alto do ano", "Feriados prolongados", "1ª parcela do 13º", "Natal e Ano-Novo"],
    fatores: [
      ["Mercado", "Preço da arroba do boi", "Indicador do boi (Cepea) e ciclo pecuário", "Arroba alta aperta a margem se o preço de venda não acompanha"],
      ["Mercado", "Frango e porco", "Preço do frango e do suíno", "Consumidor troca de proteína quando a carne sobe"],
      ["Renda", "Salário, 13º e programas sociais", "Datas de pagamento", "Concentram o movimento"],
      ["Geopolítica", "Exportação de carne", "Embarques para a China", "Exportação forte sobe o preço interno"],
      ["Tributário", "Carnes na cesta básica", "Alíquota zero de IBS/CBS", "Rever preço e crédito"]],
    tend: [["Carnes na cesta básica", "Carnes com alíquota zero de IBS/CBS: conferir a tributação de cada produto."], ["Fidelidade", "Lista de transmissão e cartão fidelidade sustentam o fim de semana."], ["Compra no vale", "Comprar no vale da arroba e pagar depois do pico."]],
    camp: ["Kits econômicos e promoções de fim de mês", "Kits de churrasco de Carnaval", "Cartão fidelidade", "Peixes na Semana Santa", "Negociar compra antes da alta da arroba", "Festa junina", "Kits de férias", "Kit churrasco do Dia dos Pais", "Rever preços com a arroba alta", "Kits de feriado", "Encomendas de fim de ano com sinal", "Natal: cortes nobres sob encomenda"] },
  moveis: { nome: "Móveis e decoração", idx: [0.8, 0.8, 0.9, 0.95, 1.15, 1.0, 0.9, 0.95, 0.95, 1.0, 1.2, 1.4],
    motor: "Venda de bens duráveis financiada pelo crédito ao consumidor. Depende de juros, de imóveis entregues e do custo da madeira e do frete.",
    picos: "Maio (noivas), novembro e dezembro", vales: "Janeiro a março",
    cal: ["Contas de início de ano", "Movimento fraco", "Feira de noivas", "Imóveis entregues", "Dia das Mães e noivas", "Namorados", "Inverno: estofados", "Dia dos Pais", "Primavera: área externa", "Encomendas para o Natal", "Black Friday e 13º", "Natal"],
    fatores: [["Crédito", "Juros e Selic", "Taxa do crediário e Selic", "Juros altos derrubam venda parcelada"], ["Mercado", "Imóveis entregues", "Lançamentos e entregas na região", "Casa nova gera compra de móveis"], ["Custo", "Madeira, MDF e frete", "Preço da madeira e do diesel", "Pressiona a margem"]],
    tend: [["Crédito ao consumidor", "Antecipar recebíveis só quando a taxa for menor que a margem."], ["Sob medida", "Sinal na encomenda financia a produção."], ["Reforma tributária", "Indústria e comércio de móveis na CBS em 2027: rever preço e créditos."]],
    camp: ["Liquidação de mostruário", "Encomendas com sinal", "Feira de noivas", "Parcerias com construtoras", "Dia das Mães", "Namorados", "Estofados de inverno", "Dia dos Pais", "Área externa", "Encomendas para o Natal", "Black Friday com pronta-entrega", "Natal e cartão-presente"] },
  representacao: { nome: "Representação comercial (B2B)", idx: [0.85, 0.9, 1.0, 1.0, 1.05, 1.0, 1.0, 1.05, 1.05, 1.05, 1.05, 1.0],
    motor: "Comissão sobre os pedidos das representadas. Depende das metas da indústria, da saúde dos lojistas e do prazo de pagamento da comissão.",
    picos: "Segundo semestre (pedidos para o fim do ano)", vales: "Janeiro e fevereiro",
    cal: ["Metas do ano com as representadas", "Lojistas sem caixa", "Feiras do setor", "Pedidos do 2º trimestre", "Pedidos de inverno", "Revisão de carteira", "Pedidos do 2º semestre", "Pedidos de primavera", "Pedidos de Natal", "Últimos pedidos com entrega no ano", "Black Friday dos lojistas", "Planejamento com as representadas"],
    fatores: [["Mercado", "Vendas do varejo", "Vendas do comércio (IBGE)", "Lojista fraco compra menos"], ["Crédito", "Juros", "Selic", "Juros altos reduzem estoque nos lojistas"], ["Tributário", "Crédito de IBS/CBS ao cliente B2B", "Regime das representadas", "Quem compra de empresa do Simples quer crédito"]],
    tend: [["Crédito B2B", "Avaliar o recolhimento do IBS/CBS por fora do Simples."], ["Comissão", "Rever a base da comissão com e sem imposto."], ["Carteira ABC", "Visitas pela curva ABC de clientes."]],
    camp: ["Metas com cada representada", "Visitas à curva A", "Feiras", "Pedidos do 2º trimestre", "Pedidos de inverno", "Carteira inativa", "Pedidos do 2º semestre", "Primavera", "Pedidos de Natal", "Últimos pedidos do ano", "Black Friday dos lojistas", "Planejamento 2028"] },
  mei: { nome: "MEI e serviços pessoais", idx: [0.95, 1.0, 0.9, 0.95, 1.0, 1.0, 1.0, 0.95, 0.95, 1.0, 1.05, 1.25],
    motor: "Atendimento direto ao consumidor, puxado por datas de pagamento e datas comemorativas. O limite anual do MEI é o principal risco.",
    picos: "Dezembro e datas comemorativas", vales: "Março e agosto",
    cal: ["Contas de início de ano", "Carnaval", "Movimento fraco", "Páscoa", "Dia das Mães", "Namorados", "Férias", "Movimento fraco", "Primavera", "Dia das Crianças", "13º e fim de ano", "Festas"],
    fatores: [["Regulatório", "Limite anual do MEI", "Faturamento acumulado do ano", "Passar do limite gera desenquadramento e imposto retroativo"], ["Renda", "Salário e 13º dos clientes", "Datas de pagamento", "Concentram a demanda"]],
    tend: [["Limite do MEI", "Acompanhar o faturamento mês a mês."], ["DAS em dia", "Débito automático evita multa."], ["Reserva", "Separar 10% dos meses bons."]],
    camp: ["Agenda do mês", "Horários estendidos no Carnaval", "Pacote mensal para clientes fiéis", "Páscoa", "Dia das Mães", "Namorados", "Férias", "Indicação premiada", "Primavera", "Dia das Crianças", "Pacotes antecipados", "Agenda cheia com sinal"] },
  entidade: { nome: "Entidade e terceiro setor", idx: [1.2, 1.0, 1.0, 1.0, 1.0, 1.0, 0.9, 0.9, 0.95, 0.95, 1.0, 1.1],
    motor: "Contribuições de associados, doações, repasses públicos e eventos. Repasses dependem de convênios e do calendário do orçamento público.",
    picos: "Janeiro (anuidades) e dezembro (campanhas)", vales: "Julho e agosto",
    cal: ["Anuidades", "Novos associados", "Prestação de contas", "Evento do semestre", "Convênios", "Prestação de contas do semestre", "Inadimplência", "Eventos", "Planejamento", "Doações", "Assembleia", "Campanha de Natal"],
    fatores: [["Público", "Repasses e emendas", "Calendário do orçamento e empenhos", "Atraso de repasse trava a operação"], ["Associados", "Inadimplência", "% de anuidades em atraso", "Base do caixa fixo"], ["Regulatório", "Imunidade e isenção na reforma", "Documentação em dia", "Mantém os benefícios"]],
    tend: [["Imunidade", "Benefícios mantidos com documentação em dia."], ["Contribuição recorrente", "Boleto ou PIX automático."], ["Prestação de contas", "Relatórios trimestrais."]],
    camp: ["Cobrança das anuidades", "Novos associados", "Prestação de contas", "Evento do semestre", "Parcerias", "Prestação de contas", "Inadimplência", "Eventos", "Planejamento", "Doações", "Assembleia", "Natal e renovação"] },
  contabil: { nome: "Contabilidade e consultoria (Vital)", idx: [0.902, 0.875, 0.964, 0.918, 1.170, 0.979, 1.125, 1.108, 0.992, 0.999, 0.911, 1.056], hist: true,
    motor: "Honorários mensais recorrentes mais serviços avulsos concentrados no calendário fiscal (IRPF, ITR, LCDPR) e nos projetos de consultoria.",
    picos: "Maio (IRPF), julho e agosto (ITR e diagnósticos)", vales: "Janeiro, fevereiro, abril e novembro",
    cal: ["Opção pelo Simples até 31/01; reajuste de honorários", "Informes de rendimento; pré-venda do IRPF", "IRPF aberto", "Entregas do IRPF", "Prazo final do IRPF", "Diagnósticos do 2º semestre", "Plano Safra e projetos de crédito", "ITR e georreferenciamento", "Prazo da DITR", "Planejamento tributário", "Black Friday de serviços", "Fechamento do ano dos clientes"],
    fatores: [["Regulatório", "Reforma tributária", "Regulamentação do IBS/CBS", "Todo cliente precisa de revisão de regime e preço"], ["Regulatório", "Calendário fiscal", "Prazos de IRPF, ITR e LCDPR", "Concentram serviços avulsos"], ["Clientes", "Recorrência", "% da receita em contratos mensais", "Base que paga o custo fixo"]],
    tend: [["Reforma tributária", "2027 é o ano da CBS: diagnóstico pago para todo cliente."], ["CNPJ do produtor", "Dispensado até 2028, mas há quem ganhe se antecipando."], ["Recorrência", "Converter avulsos em contratos mensais."]],
    camp: ["Plano anual 12 por 10 e revisão do regime", "Pré-venda do IRPF 2027", "Mutirão de IRPF e check-up fiscal", "Entrega do IRPF com cobrança na entrega", "Retificações e malha fina", "Diagnóstico financeiro do produtor", "BPO e painel com 1º mês grátis", "ITR e georreferenciamento", "DITR e fechamento do ano", "Planejamento tributário 2028", "Green Friday: check-up grátis e até 40% na tabela", "Reajuste e fechamento do ano"] },
  pf: { nome: "Pessoa física / a definir", idx: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    motor: "Defina o setor do cliente para carregar o que move o caixa dele.", picos: "Defina o setor", vales: "–",
    cal: ["", "Informes de rendimento", "IRPF", "IRPF", "Prazo do IRPF", "", "", "", "", "", "1ª parcela do 13º", "2ª parcela do 13º"],
    fatores: [["Regulatório", "IRPF", "Recibos e informes", "Restituição ou imposto a pagar"]],
    tend: [["Defina o setor", "Escolha o setor para carregar a análise."], ["IRPF 2027", "Organizar recibos desde janeiro."], ["Reserva", "Reserva de 6 meses de despesas."]],
    camp: ["", "", "", "", "", "", "", "", "", "", "", ""] },
};
SETORES.saude = SETORES.aph; SETORES.servicos = SETORES.climatizacao;
const SETOR_ORD = ["agro", "agro_leite", "agro_corte", "servicos_agro", "aph", "climatizacao", "provedor", "automacao", "confeitaria", "alimentos", "moveis", "representacao", "mei", "entidade", "contabil", "pf"];

/* ---------- estado ---------- */
const S = { clientes: [], atual: null, meses: {}, ro: false, gSetor: "agro" };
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
  const vistos = new Set();
  SETOR_ORD.concat(Object.keys(grupos)).forEach((k) => { const g = grupos[k]; if (!g || vistos.has(k)) return; vistos.add(k);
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

/* ---------- diagnóstico por linha de receita (dados conciliados do cliente) ---------- */
const NAT = { recorrente: ["Recorrente", "#1F7A3F", "#E1F2E5"], contrato: ["Contrato", "#1F7A3F", "#E1F2E5"], sazonal: ["Sazonal", "#9A6200", "#FFF3D6"], evento: ["Por evento", "#9A6200", "#FFF3D6"], safra: ["Safra", "#9A6200", "#FFF3D6"], avulso: ["Sob demanda", "#2F6FA6", "#E3EDF6"], ajuste: ["Ajuste", "#57665A", "#E8EFE4"] };
function statsLinha(serie, meses) {
  const ult = meses.slice(-12), v = ult.map((k) => Number(serie[k] || 0)), tot = v.reduce((a, b) => a + b, 0), m = tot / (v.length || 1);
  const cv = m ? Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length) / m : 0;
  const anoU = meses[meses.length - 1].slice(0, 4), anoA = String(Number(anoU) - 1), mm = meses.filter((k) => k.startsWith(anoU)).map((k) => k.slice(5)).filter((x) => meses.includes(anoA + "-" + x));
  const a = mm.reduce((s, x) => s + Number(serie[anoU + "-" + x] || 0), 0), b = mm.reduce((s, x) => s + Number(serie[anoA + "-" + x] || 0), 0);
  const porMes = Array(12).fill(0).map(() => []); meses.forEach((k) => porMes[Number(k.slice(5)) - 1].push(Number(serie[k] || 0)));
  const med = porMes.map((l) => l.length ? l.reduce((x, y) => x + y, 0) / l.length : -1), top = med.map((x, i) => [x, i]).filter((x) => x[0] > 0).sort((x, y) => y[0] - x[0]).slice(0, 2).map((x) => MC[x[1]]);
  return { tot, cv, var: b ? (a / b - 1) * 100 : null, varTxt: mm.length ? `${anoU} × ${anoA} (${MC[Number(mm[0]) - 1].toLowerCase()}–${MC[Number(mm[mm.length - 1]) - 1].toLowerCase()})` : "", top };
}
function spark(serie, meses) {
  const v = meses.map((k) => Number(serie[k] || 0)), mx = Math.max(1, ...v), W = 260, H = 46, bw = W / v.length;
  return `<svg viewBox="0 0 ${W} ${H + 12}" width="100%" role="img" aria-label="Receita mês a mês" style="max-height:70px">${v.map((x, i) => `<rect x="${i * bw + 1}" y="${H - x / mx * H}" width="${Math.max(1, bw - 2)}" height="${Math.max(x > 0 ? 1 : 0, x / mx * H)}" rx="1.5" fill="${meses[i].startsWith(meses[meses.length - 1].slice(0, 4)) ? "#00582F" : "#A9B7A5"}"><title>${MC[Number(meses[i].slice(5)) - 1]}/${meses[i].slice(2, 4)}: ${brl(x)}</title></rect>`).join("")}<text x="0" y="${H + 11}" font-size="9" fill="#57665A">${MC[Number(meses[0].slice(5)) - 1]}/${meses[0].slice(2, 4)}</text><text x="${W}" y="${H + 11}" font-size="9" fill="#57665A" text-anchor="end">${MC[Number(meses[meses.length - 1].slice(5)) - 1]}/${meses[meses.length - 1].slice(2, 4)}</text></svg>`;
}
function perfilHtml(c) {
  const P = c.perfil || {}, L = c.linhas || {}, nomes = Object.keys(L);
  if (!P.resumo && !nomes.length) return "";
  const meses = [...new Set(nomes.flatMap((n) => Object.keys(L[n])))].sort();
  const st = nomes.map((n) => [n, statsLinha(L[n], meses)]), tot = st.reduce((a, [, x]) => a + Math.max(0, x.tot), 0);
  st.sort((a, b) => b[1].tot - a[1].tot);
  const estab = (cv) => cv < 0.25 ? ["Estável", "ok"] : cv < 0.6 ? ["Oscila", "warn"] : ["Muito irregular", "bad"];
  const cards = st.map(([n, x]) => { const d = Object.fromEntries(Object.entries((P.linhas || {})[n] || {}).filter(([, v]) => v && v !== "–")), nat = NAT[d.nat] || null, e = estab(x.cv);
    return `<div class="lin"><div class="linh"><b>${esc(n)}</b>${nat ? `<span class="st" style="color:${nat[1]};background:${nat[2]}">${nat[0]}</span>` : ""}</div>
      <div class="linv"><span>${brl(x.tot)}</span><small>${(tot ? x.tot / tot * 100 : 0).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% da receita · últimos ${Math.min(12, meses.length)} meses</small></div>
      ${spark(L[n], meses)}
      <div class="linst"><span title="${esc(x.varTxt)}">${x.var == null ? "Sem base de comparação" : x.var > 300 ? "▲ mais de 300% no ano" : `${x.var >= 0 ? "▲" : "▼"} ${Math.abs(x.var).toLocaleString("pt-BR", { maximumFractionDigits: 0 })}% no ano`}</span><span class="tag-${e[1]}">${e[0]}</span>${x.top.length ? `<span>Mais forte: ${x.top.join(", ")}</span>` : ""}</div>
      ${d.motor ? `<p><b>O que move:</b> ${esc(d.motor)}</p>` : ""}${d.risco ? `<p><b>Risco:</b> ${esc(d.risco)}</p>` : ""}${d.acao ? `<p><b>Ação 2027:</b> ${esc(d.acao)}</p>` : ""}</div>`; }).join("");
  return `${P.resumo || (P.achados || []).length ? `<section class="card"><div class="eyebrow">Diagnóstico do CFO</div><h2 style="font-size:1.1rem;margin:2px 0 6px">O que os números mostram</h2>${P.resumo ? `<p style="margin:0 0 8px">${esc(P.resumo)}</p>` : ""}
    ${(P.achados || []).length ? `<ol class="achados">${P.achados.map((a) => `<li><b>${esc(a[0])}.</b> ${esc(a[1])}</li>`).join("")}</ol>` : ""}</section>` : ""}
  ${nomes.length ? `<section class="card"><h2 style="font-size:1.1rem">Linhas de receita</h2><p class="note" style="margin-bottom:10px">Receita conciliada separada por linha de negócio${P.fonte_linhas ? " · " + esc(P.fonte_linhas) : ""}. Barras verdes: ano mais recente.</p><div class="lins">${cards}</div></section>` : ""}`;
}
function idxBar(id) {
  const W = 760, H = 150, base = H - 24, mx = Math.max(...id) * 1.1, band = W / 12, bw = band * 0.6;
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Entradas de caixa por mês (100 = mês médio)">${id.map((v, i) => { const x = i * band + (band - bw) / 2, h = v / mx * (base - 10), fr = v < 0.95, fo = v > 1.05;
    return `<rect x="${x}" y="${base - h}" width="${bw}" height="${h}" rx="3" fill="${fr ? "#2F6FA6" : fo ? "#79C25B" : "#C5C9BC"}"><title>${MES[i]}: ${Math.round(v * 100)} (100 = mês médio)</title></rect><text x="${x + bw / 2}" y="${base - h - 4}" text-anchor="middle" font-size="11" fill="#18241B">${Math.round(v * 100)}</text><text x="${x + bw / 2}" y="${H - 6}" text-anchor="middle" font-size="12" fill="#57665A">${MC[i]}</text>`; }).join("")}<line x1="0" x2="${W}" y1="${base - 1 / mx * (base - 10)}" y2="${base - 1 / mx * (base - 10)}" stroke="#57665A" stroke-dasharray="4 4"/></svg><p class="note" style="margin:0">Entradas de caixa típicas por mês (100 = mês médio). Azul: meses fracos; verde: meses fortes.</p>`;
}
function fatoresHtml(st) {
  if (!(st.fatores || []).length) return "";
  return `<section class="card tbl"><h2 style="font-size:1.1rem;margin-bottom:4px">Fatores externos que movem o caixa</h2><p class="note" style="margin-bottom:8px">O que acompanhar em 2027 e como cada fator chega ao caixa.</p>
    <table><thead><tr><th style="width:110px">Grupo</th><th>Fator</th><th>O que monitorar</th><th>Efeito no caixa</th></tr></thead><tbody>${st.fatores.map(([g, f, i, e]) => `<tr><td><span class="st" style="background:var(--surface-2)">${esc(g)}</span></td><td><b>${esc(f)}</b></td><td>${esc(i)}</td><td>${esc(e)}</td></tr>`).join("")}</tbody></table></section>`;
}

/* ---------- visão geral ---------- */
function geral() {
  S.atual = "geral"; lista();
  const cards = S.clientes.filter((c) => Number(c.base_mensal) > 0).map((c) => { const p = proj(c); return `<div class="mini" data-c="${esc(c.cliente)}"><b>${esc(c.cliente)}</b><span class="note">${esc((SETORES[c.setor] || SETORES.pf).nome)} · ${brl(p.reduce((a, b) => a + b, 0))} em 2027</span>${barras(p, Array(12).fill(null), 120)}</div>`; }).join("");
  const sem = S.clientes.filter((c) => !(Number(c.base_mensal) > 0)).length;
  $("#app").innerHTML = `
  <div class="printhead"><img src="/vitalagroenegocios/logo.png" alt=""><div><b>Planejamento 2027 · O que move o caixa por setor</b><span>Vital Agro &amp; Negócios · CNPJ 54.146.859/0001-32</span></div></div>
  <section class="card"><div class="eyebrow">Visão geral</div><h1>O que move o caixa em 2027, setor a setor</h1>
    <p class="muted">Cada negócio tem o próprio calendário: o produtor depende de clima, safra, preço e dólar; quem trabalha com eventos depende da agenda da cidade e da estação seca; o varejo, das datas e da renda. Escolha o setor para ver o que move o caixa mês a mês, ou um cliente à esquerda para ver o diagnóstico com os números conciliados dele.</p>
    <div class="noprint" style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn p" onclick="print()">🖨️ Gerar PDF</button><a class="btn" href="https://claude.ai/artifact/7hn4bBxrrvmyNLjXvdWYXx" target="_blank" rel="noopener">📄 Documento completo</a></div></section>
  <section class="card"><div class="form noprint" style="margin-bottom:10px"><label>Setor<select id="gSetor">${SETOR_ORD.filter((k) => k !== "pf").map((k) => `<option value="${k}" ${k === S.gSetor ? "selected" : ""}>${esc(SETORES[k].nome)}</option>`).join("")}</select></label></div><div id="gMapa"></div></section>
  <section class="card"><h2 style="font-size:1.1rem;margin-bottom:8px">Tendências 2027 para todos os clientes</h2><div class="trend">${REFORMA.map(([t, d]) => `<div><b>${esc(t)}</b>${esc(d)}</div>`).join("")}</div></section>
  <section class="card"><h2 style="font-size:1.1rem">Clientes com projeção</h2><p class="note" style="margin-bottom:10px">${sem ? sem + " clientes ainda sem faturamento médio informado: abra cada um para preencher." : "Todos os clientes têm base informada."}</p><div class="grid2">${cards || '<p class="note">Nenhum cliente com base ainda.</p>'}</div></section>`;
  $("#app").querySelectorAll(".mini").forEach((d) => d.onclick = () => abrir(d.dataset.c));
  const mapa = () => { const k = $("#gSetor").value, st = SETORES[k]; S.gSetor = k;
    $("#gMapa").innerHTML = `<h2 style="font-size:1.1rem">${esc(st.nome)}</h2><p style="margin:4px 0 4px">${esc(st.motor)}</p><p class="note" style="margin-bottom:10px">Picos: ${esc(st.picos)}. Vales: ${esc(st.vales)}.</p>${idxBar(norm(st.idx))}
      <div class="tbl" style="margin-top:10px"><table><thead><tr><th style="width:100px">Mês</th><th>O que move o caixa</th><th>Estratégia de caixa</th></tr></thead><tbody>${MES.map((m, i) => `<tr><td><b>${m}</b></td><td>${esc(st.cal[i])}</td><td>${esc(st.camp[i])}</td></tr>`).join("")}</tbody></table></div>` + fatoresHtml(st).replace('<section class="card tbl">', '<div class="tbl" style="margin-top:14px">').replace(/<\/section>$/, "</div>"); };
  $("#gSetor").onchange = mapa; mapa();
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
    <p style="margin:6px 0 6px">${esc(st.motor)}</p><p class="muted" style="margin:0 0 12px">Picos: ${esc(st.picos)}. Vales: ${esc(st.vales)}.</p>
    ${ro ? `<div class="noprint" style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn p" onclick="print()">🖨️ Gerar PDF</button></div>` : ""}
    <div class="form noprint" ${ro ? "hidden" : ""}>
      <label>Setor<select id="fSetor">${SETOR_ORD.map((k) => `<option value="${k}" ${k === c.setor ? "selected" : ""}>${esc(SETORES[k].nome)}</option>`).join("")}</select></label>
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
  ${perfilHtml(c)}
  <section class="card"><h2 style="font-size:1.1rem">Projeção mês a mês</h2><p class="note" style="margin-bottom:6px">Em azul, os meses mais de 5% abaixo da média. O traço verde é a meta ajustada. ${curva} ${tot ? (Math.max(...p) * 1.08 > 1.08e6 ? "Valores nas barras em R$ milhões." : "Valores nas barras em R$ mil.") : ""}</p>
    ${tot ? barras(p, metas) : `<p class="note">${ro ? "A Vital está preparando a base do seu faturamento." : "Informe o faturamento médio mensal para calcular a projeção."}</p>`}</section>
  ${nHist(c) ? historico(c, p) : ""}
  ${fatoresHtml(st)}
  <section class="card"><h2 style="font-size:1.1rem;margin-bottom:8px">Tendências 2027</h2><div class="trend">${st.tend.concat(REFORMA.slice(0, 2)).map(([t, d]) => `<div><b>${esc(t)}</b>${esc(d)}</div>`).join("")}</div></section>
  <section class="card tbl"><h2 style="font-size:1.1rem;margin-bottom:4px">Plano de ação 2027</h2><p class="note noprint" style="margin-bottom:8px">${ro ? "Metas e campanhas combinadas com a Vital. Para ajustar, fale com a sua consultora." : "Edite direto na tabela: tudo é salvo sozinho."}</p>
    <table><thead><tr><th style="width:150px">Mês · o que move o caixa</th><th style="width:60px">Índice</th><th style="width:100px">Projeção</th><th style="width:120px">Meta (R$)</th><th>Estratégia de caixa</th><th>Ação / responsável</th><th style="width:150px">Status</th></tr></thead><tbody>
    ${MES.map((m, i) => { const r = S.meses[i + 1] || {}; const fr = p[i] < media * 0.95, fo = p[i] > media * 1.05;
      return `<tr class="${fr ? "fraco" : fo ? "forte" : ""}" data-m="${i + 1}"><td><b>${m}</b><div class="note">${esc(st.cal[i] || DATAS[i])}</div></td><td class="num">${idn[i].toLocaleString("pt-BR", { maximumFractionDigits: 2 })}</td><td class="num">${tot ? brl(p[i]) : "–"}</td>
        <td><input type="number" min="0" step="100" data-f="meta" value="${r.meta ?? ""}" placeholder="${tot ? p[i] : ""}"></td>
        <td><textarea data-f="campanha" rows="2" placeholder="${esc(st.camp[i])}" aria-label="Estratégia de ${m}">${esc(r.campanha ?? st.camp[i])}</textarea></td>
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
