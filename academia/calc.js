/* Academia Vital · Calculadoras tributárias (uso interno e estudo) */
(function(){
const R = v => (Math.round((+v||0)*100+1e-9)/100);
const brl = v => (+v||0).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const pct = v => (+v||0).toLocaleString("pt-BR",{maximumFractionDigits:2})+"%";
const num = (v,d=2) => (+v||0).toLocaleString("pt-BR",{minimumFractionDigits:d,maximumFractionDigits:d});
const SUL_SE = ["SP","RJ","MG","PR","SC","RS"];
const UFS = ["AC","AL","AM","AP","BA","CE","DF","ES","GO","MA","MG","MS","MT","PA","PB","PE","PI","PR","RJ","RN","RO","RR","RS","SC","SE","SP","TO"];
const aliqInter = (o,d,imp) => imp ? 4 : (o===d ? null : (SUL_SE.includes(o) && !SUL_SE.includes(d) ? 7 : 12));

const CALCS = {
  imp:{t:"🌎 Importação", d:"Do valor aduaneiro ao custo desembaraçado: II, IPI, PIS/Cofins, Siscomex e ICMS por dentro."},
  icms:{t:"🚚 ICMS", d:"Cálculo por dentro, alíquota interestadual, DIFAL e substituição tributária com MVA ajustada."},
  ipi:{t:"🏭 Apuração do IPI", d:"Débitos das saídas menos créditos das entradas, com o crédito presumido do atacadista (art. 227)."},
  preco:{t:"🏷️ Preço de venda", d:"Preço com tributos por dentro (markup divisor) e a decomposição de cada real vendido."},
  ben:{t:"🎁 Benefícios ICMS", d:"Convênio 52/91 (máquinas), 100/97 (insumos agro, com estorno de crédito) e 106/96 (crédito presumido do transporte)."},
  iob:{t:"🔎 IOB × Claude", d:"Registro das consultas feitas na IOB e no Claude ao mesmo tempo, para medir a exatidão e decidir sobre a assinatura da IOB."},
};
const DTIPO = ["Empresa (uso, consumo ou ativo)","Consumidor final (não contribuinte)"];
const VTIPO = ["Preço da nota (já com ICMS)","Custo sem ICMS (o vendedor forma o preço)"];
const BMODO = [["c52","Conv. 52/91 · máquinas"],["c100","Conv. 100/97 · insumos agro"],["c106","Conv. 106/96 · transporte"]];
const EX = {
  imp:{merc:10000,frete:300,seg:800,cambio:5.5,ii:20,ipi:10,pis:2.1,cof:9.65,adic:1,outras:0,icms:17,cred:false},
  icms:{modo:"dentro",valor:10000,aliq:17,orig:"SP",dest:"GO",imp:false,interna:19,mva:44,ipiv:0,desp:0,simples:false,dtipo:DTIPO[0],vtipo:VTIPO[0],fcp:0},
  ipi:{ipiEnt:2500,atac:20000,atacAliq:10,saldo:0,vendas:80000,vendasAliq:15},
  preco:{custo:1000,icms:18,pis:0.65,cof:3,desp:0,lucro:0},
  ben:{modo:"c52",valor:150000,aliq:20,carga:8.8,cred:6000,manter:true,red:60,estorno:true,receita:350000,creditos:0},
};
const EXB = {c52:{valor:150000,aliq:20,carga:8.8,cred:6000,manter:true},c100:{valor:100000,aliq:12,red:60,cred:7000,estorno:true},c106:{receita:350000,aliq:12,creditos:0}};
let atual = "imp", treino = false;
const VIS = () => Object.entries(CALCS).filter(([k])=>k!=="iob"||!(typeof S!=="undefined"&&S.aluno));
const st = {}; Object.keys(EX).forEach(k=>st[k]={...EX[k]});

function campo(id,label,val,extra=""){ return `<div class="field"><label for="c_${id}">${label}</label><input id="c_${id}" data-k="${id}" type="number" step="any" inputmode="decimal" value="${val}" ${extra}></div>`; }
function sel(id,label,val,opts){ return `<div class="field"><label for="c_${id}">${label}</label><select id="c_${id}" data-k="${id}">${opts.map(o=>`<option ${o===val?"selected":""}>${o}</option>`).join("")}</select></div>`; }
function chk(id,label,val){ return `<label class="cchk"><input type="checkbox" id="c_${id}" data-k="${id}" ${val?"checked":""}> ${label}</label>`; }
function tabela(rows){ return `<table class="ctab"><tbody>${rows.map(([a,b,c])=>`<tr class="${c||""}"><td>${a}</td><td>${b}</td></tr>`).join("")}</tbody></table>`; }

/* ---------- formulários ---------- */
function form(k){
  const s = st[k];
  if (k==="imp") return `<div class="grid3">
    ${campo("merc","Mercadoria (moeda estrangeira)",s.merc)}${campo("frete","Frete internacional",s.frete)}${campo("seg","Seguro internacional",s.seg)}
    ${campo("cambio","Câmbio (R$)",s.cambio)}${campo("ii","II % (TEC)",s.ii)}${campo("ipi","IPI % (TIPI)",s.ipi)}
    ${campo("pis","PIS-Importação %",s.pis)}${campo("cof","Cofins-Importação %",s.cof)}${campo("icms","ICMS % (interna do estado)",s.icms)}
    ${campo("adic","Nº de adições na DI",s.adic,'min="1" step="1"')}${campo("outras","Outras despesas aduaneiras (R$)",s.outras)}</div>
    <p class="note">Outras despesas: AFRMM, capatazia etc., quando o RICMS do estado manda incluir na base do ICMS.</p>
    ${chk("cred","Insumo de indústria no Lucro Real (mostrar créditos recuperáveis)",s.cred)}`;
  if (k==="icms") return `<div class="row">${[["dentro","Por dentro"],["inter","Interestadual e DIFAL"],["st","Substituição tributária"]].map(([m,l])=>`<button type="button" class="btn sm ${s.modo===m?"primary":""}" data-modo="${m}">${l}</button>`).join("")}</div>
    <div class="grid3">${s.modo==="dentro" ? campo("valor","Valor sem ICMS (R$)",s.valor)+campo("aliq","Alíquota %",s.aliq)
      : campo("valor", s.modo==="st"?"Valor da mercadoria (R$)":"Valor da operação com ICMS (R$)", s.valor)+sel("orig","UF de origem",s.orig,UFS)+sel("dest","UF de destino",s.dest,UFS)+campo("interna","Alíquota interna do destino %",s.interna)
        + (s.modo==="inter" ? sel("dtipo","Quem compra",s.dtipo,DTIPO)+campo("fcp","FCP % (0 se o produto não tem)",s.fcp)+(s.dtipo===DTIPO[1]?sel("vtipo","O valor informado é",s.vtipo,VTIPO):"") : "")
        + (s.modo==="st" ? campo("mva","MVA original %",s.mva)+campo("ipiv","IPI da nota (R$)",s.ipiv)+campo("desp","Frete, seguro e despesas (R$)",s.desp) : "")}</div>
    ${s.modo!=="dentro" ? chk("imp","Mercadoria importada (alíquota de 4%)",s.imp) : ""}
    ${s.modo==="st" ? chk("simples","Remetente do Simples Nacional (usa a MVA original)",s.simples) : ""}
    ${s.modo!=="dentro" ? `<p class="note">Confira a alíquota interna no RICMS do destino (GO 19%, DF 20%). Goiás cobra o DIFAL de empresa pela base dupla (RCTE, art. 65, IV); o DF, pela base única.</p>` : ""}`;
  if (k==="ipi") return `<div class="grid3">
    ${campo("ipiEnt","IPI destacado nas compras de insumos (R$)",s.ipiEnt)}${campo("atac","Compras de atacadista não contribuinte (R$)",s.atac)}${campo("atacAliq","Alíquota TIPI desses insumos %",s.atacAliq)}
    ${campo("vendas","Vendas do mês (R$, sem IPI)",s.vendas)}${campo("vendasAliq","Alíquota TIPI das vendas %",s.vendasAliq)}${campo("saldo","Saldo credor do mês anterior (R$)",s.saldo)}</div>`;
  if (k==="ben") return `<div class="row">${BMODO.map(([m,l])=>`<button type="button" class="btn sm ${s.modo===m?"primary":""}" data-bmodo="${m}">${l}</button>`).join("")}</div>
    <div class="grid3">${s.modo==="c52" ? campo("valor","Valor da venda (R$)",s.valor)+campo("aliq","Alíquota da operação %",s.aliq)+campo("carga","Carga efetiva do convênio %",s.carga)+campo("cred","Créditos do mês (R$)",s.cred)
      : s.modo==="c100" ? campo("valor","Valor da operação (R$)",s.valor)+campo("aliq","Alíquota %",s.aliq)+campo("red","Redução da base %",s.red)+campo("cred","Crédito da compra (R$)",s.cred)
      : campo("receita","Receita de fretes do mês (R$)",s.receita)+campo("aliq","Alíquota do ICMS %",s.aliq)+campo("creditos","Créditos reais do mês (diesel, pneus, peças…)",s.creditos)}</div>
    ${s.modo==="c52" ? chk("manter","Estado dispensa o estorno do crédito (manter crédito integral)",s.manter) : s.modo==="c100" ? chk("estorno","Estornar o crédito na proporção da redução (art. 32, II, Conv. ICM 66/88)",s.estorno) : ""}
    <p class="note">${s.modo==="c52"?"Anexo I (industriais): carga 8,8% interna; Anexo II (agrícolas): 5,6% interna e 4,1% do Sul/Sudeste para N/NE/CO/ES. Prorrogado até 31/12/2028. Confira a NCM no anexo.":s.modo==="c100"?"Insumos agropecuários. Os estados podem dispensar o estorno; confira o RICMS.":"Opcional, exceto transporte aéreo. Quem opta perde todos os outros créditos."}</p>`;
  if (k==="preco") return `<div class="row">${[["Presumido",0.65,3],["Real",1.65,7.6]].map(([n,p,c])=>`<button type="button" class="btn sm" data-preset="${p},${c}">PIS/Cofins ${n}</button>`).join("")}</div>
    <div class="grid3">${campo("custo","Custo ou preço líquido desejado (R$)",s.custo)}${campo("icms","ICMS %",s.icms)}${campo("pis","PIS %",s.pis)}
    ${campo("cof","Cofins %",s.cof)}${campo("desp","Despesas variáveis % (comissão, cartão, frete)",s.desp)}${campo("lucro","Margem de lucro %",s.lucro)}</div>`;
}

/* ---------- cálculos ---------- */
function calc(k){
  const s = st[k]; const P = []; let rows = [], alerta = "";
  if (k==="imp"){
    const vaM = s.merc+s.frete+s.seg, va = R(vaM*s.cambio), ii = R(va*s.ii/100), ipi = R((va+ii)*s.ipi/100);
    const pis = R(va*s.pis/100), cof = R(va*s.cof/100), sis = R(115.67 + 38.56*Math.max(1,Math.round(s.adic)));
    const soma = R(va+ii+ipi+pis+cof+sis+s.outras), base = R(soma/(1-s.icms/100)), icms = R(base*s.icms/100);
    const trib = R(ii+ipi+pis+cof+icms+sis), custo = R(va+trib+s.outras);
    rows = [["Valor aduaneiro",brl(va)],["Imposto de Importação",brl(ii)],["IPI",brl(ipi)],["PIS-Importação",brl(pis)],["Cofins-Importação",brl(cof)],["Taxa Siscomex",brl(sis)],
      ...(s.outras?[["Outras despesas aduaneiras",brl(s.outras)]]:[]),["Base do ICMS (por dentro)",brl(base)],["ICMS",brl(icms)],
      ["Total de tributos e taxa",brl(trib),"sub"],["Custo desembaraçado",brl(custo),"tot"],["Carga sobre o valor aduaneiro",pct(va?trib/va*100:0)]];
    if (s.cred){ const cr = R(ipi+pis+cof+icms); rows.push(["(−) Créditos recuperáveis (IPI, PIS, Cofins e ICMS)",brl(cr)],["Custo líquido para o estoque",brl(R(custo-cr)),"tot"]); }
    P.push(`Valor aduaneiro = (${num(s.merc)} + ${num(s.frete)} + ${num(s.seg)}) × ${num(s.cambio,4)} = <b>${brl(va)}</b>. Frete e seguro internacionais entram.`,
      `II = ${brl(va)} × ${pct(s.ii)} = <b>${brl(ii)}</b> (alíquota da TEC pela NCM).`,
      `IPI = (VA + II) ${brl(va+ii)} × ${pct(s.ipi)} = <b>${brl(ipi)}</b> (CTN art. 47, I).`,
      `PIS = VA × ${pct(s.pis)} = <b>${brl(pis)}</b>; Cofins = VA × ${pct(s.cof)} = <b>${brl(cof)}</b> (Lei 10.865/2004, arts. 7º e 8º).`,
      `Siscomex = R$ 115,67 por DI + R$ 38,56 × ${Math.max(1,Math.round(s.adic))} adição(ões) = <b>${brl(sis)}</b> (Portaria ME 4.131/2021).`,
      `ICMS por dentro: soma ${brl(soma)} ÷ (1 − ${pct(s.icms)}) = base ${brl(base)}; × ${pct(s.icms)} = <b>${brl(icms)}</b> (LC 87, art. 13, V e § 1º).`);
    if (s.cred) alerta = "Máquina para o ativo tem regra própria: ICMS em 48 meses (CIAP) e PIS/Cofins pela depreciação ou de forma imediata, conforme o caso. O IPI de bem do ativo, em regra, não gera crédito.";
  }
  if (k==="icms"){
    const sub = s.modo;
    if (sub==="dentro"){ const base = R(s.valor/(1-s.aliq/100)), ic = R(base*s.aliq/100);
      rows = [["Base de cálculo (preço com ICMS)",brl(base),"tot"],["ICMS",brl(ic),"tot"],["Alíquota efetiva sobre o valor sem imposto",pct(s.valor?ic/s.valor*100:0)]];
      P.push(`Base = valor ÷ (1 − alíquota) = ${brl(s.valor)} ÷ ${num(1-s.aliq/100,4)} = <b>${brl(base)}</b>.`,`ICMS = base × ${pct(s.aliq)} = <b>${brl(ic)}</b>. O imposto faz parte da própria base.`,`Repare: ${pct(s.aliq)} "por dentro" pesa ${pct(s.valor?ic/s.valor*100:0)} sobre o valor sem imposto.`);
    } else {
      const ai = aliqInter(s.orig,s.dest,s.imp); const interna = s.interna;
      if (sub==="inter"){
        if (ai===null){ rows=[["Operação interna","Mesma UF: sem alíquota interestadual nem DIFAL"]]; P.push("Origem e destino iguais: aplica-se a alíquota interna."); }
        else if (s.dtipo===DTIPO[1]) {
          const cust = s.vtipo===VTIPO[1], tot = interna + s.fcp, pr = cust ? R(s.valor/(1-tot/100)) : s.valor;
          const icO = R(pr*ai/100), dif = R(pr*(interna-ai)/100), fcp = R(pr*s.fcp/100);
          rows = [["Alíquota interestadual",pct(ai)],...(cust?[["Preço de venda (ICMS do destino por dentro)",brl(pr),"sub"]]:[]),["ICMS da origem (na nota)",brl(icO)],["DIFAL — GNRE 100102",brl(dif),"tot"],...(s.fcp?[["FCP — GNRE 100129",brl(fcp),"tot"]]:[]),["Quem paga","O vendedor (remetente)"]];
          P.push(`Venda a consumidor final de outro estado: Convênio ICMS 236/2021, base ÚNICA = valor da operação (cláusula segunda, § 1º).`,
            ...(cust?[`O vendedor forma o preço com a alíquota total do destino por dentro: ${brl(s.valor)} ÷ (1 − ${pct(tot)}) = <b>${brl(pr)}</b>.`]:[]),
            `ICMS da origem = ${brl(pr)} × ${pct(ai)} = <b>${brl(icO)}</b>.`,
            `DIFAL = ${brl(pr)} × (${pct(interna)} − ${pct(ai)}) = <b>${brl(dif)}</b>.`,
            ...(s.fcp?[`FCP = ${brl(pr)} × ${pct(s.fcp)} = <b>${brl(fcp)}</b>, em guia separada.`]:[]));
          alerta = "Alguns estados (ex.: MG) exigem base dupla também na venda a consumidor final. Para o Simples, confira a posição do estado (ADI 5.464/5.469).";
        }
        else { const icO = R(s.valor*ai/100), difU = R(s.valor*(interna-ai)/100), baseD = R((s.valor-icO)/(1-(interna+s.fcp)/100)), difD = R(baseD*interna/100-icO), fcpD = R(baseD*s.fcp/100);
          rows = [["Alíquota interestadual",pct(ai)],["ICMS da origem",brl(icO)],["DIFAL — base única (ex.: DF)",brl(difU)],["DIFAL — base dupla (ex.: GO)",brl(difD),"tot"],...(s.fcp?[["FCP (base dupla)",brl(fcpD),"tot"]]:[]),["Base dupla recalculada",brl(baseD)],["Quem paga","A empresa compradora"]];
          P.push(`${s.orig} → ${s.dest}: ${s.imp?"importado = 4% (RSF 13/2012)":(ai===7?"Sul/Sudeste (exceto ES) para N, NE, CO ou ES = 7%":"demais operações = 12%")} (RSF 22/1989).`,
            `ICMS da origem = ${brl(s.valor)} × ${pct(ai)} = <b>${brl(icO)}</b>.`,
            `Base única: ${brl(s.valor)} × (${pct(interna)} − ${pct(ai)}) = <b>${brl(difU)}</b>.`,
            `Base dupla: (${brl(s.valor)} − ${brl(icO)}) ÷ (1 − ${pct(interna+s.fcp)}) = ${brl(baseD)}; × ${pct(interna)} − ${brl(icO)} = <b>${brl(difD)}</b>.`,
            ...(s.fcp?[`FCP = ${brl(baseD)} × ${pct(s.fcp)} = <b>${brl(fcpD)}</b>, em guia separada.`]:[]),
            `Empresa comprando para uso, consumo ou ativo: ela recolhe (CF art. 155, § 2º, VIII, a). Cada estado define base única ou dupla. Revenda não paga DIFAL.`); }
      } else {
        const aP = ai===null ? interna : ai, intra = ai===null;
        const mvaA = (intra || s.simples) ? s.mva : R(((1+s.mva/100)*(1-aP/100)/(1-interna/100)-1)*100);
        const bProp = R(s.valor+s.desp), icP = R(bProp*aP/100), bST = R((s.valor+s.ipiv+s.desp)*(1+mvaA/100)), icST = R(Math.max(0,bST*interna/100-icP));
        rows = [["Alíquota da operação própria",pct(aP)],["MVA aplicada",pct(R(mvaA))],["ICMS próprio",brl(icP)],["Base da ST",brl(bST)],["ICMS-ST a reter",brl(icST),"tot"],["Total da nota",brl(R(s.valor+s.ipiv+s.desp+icST)),"sub"]];
        P.push(intra ? "Operação interna: usa a MVA original." : s.simples ? "Remetente do Simples: usa a MVA original, sem ajuste (Conv. ICMS 142/2018)."
            : `MVA ajustada = [(1 + ${pct(s.mva)}) × (1 − ${pct(aP)}) ÷ (1 − ${pct(interna)})] − 1 = <b>${pct(R(mvaA))}</b>.`,
          `ICMS próprio = ${brl(bProp)} × ${pct(aP)} = <b>${brl(icP)}</b>.`,
          `Base da ST = (mercadoria + IPI + despesas) ${brl(s.valor+s.ipiv+s.desp)} × (1 + ${pct(R(mvaA))}) = <b>${brl(bST)}</b>.`,
          `ICMS-ST = ${brl(bST)} × ${pct(interna)} − ${brl(icP)} = <b>${brl(icST)}</b>.`);
        alerta = "Antes de aplicar a ST: os dois estados estão no convênio ou protocolo? A NCM/CEST está listada? O destinatário é contribuinte? Há pauta em vez de MVA?";
      }
    }
  }
  if (k==="ipi"){
    const c227 = R(s.atac*0.5*s.atacAliq/100), cred = R(s.ipiEnt+c227+s.saldo), deb = R(s.vendas*s.vendasAliq/100), res = R(deb-cred);
    rows = [["Crédito do IPI destacado",brl(s.ipiEnt)],["Crédito presumido do atacadista (art. 227)",brl(c227)],["Saldo credor anterior",brl(s.saldo)],["Total de créditos",brl(cred),"sub"],["Débito das vendas",brl(deb)],
      [res>=0?"IPI a recolher":"Saldo credor para o próximo mês",brl(Math.abs(res)),"tot"],["Total da nota de venda (com IPI)",brl(R(s.vendas+deb))]];
    P.push(`Crédito do atacadista = ${brl(s.atac)} × 50% × ${pct(s.atacAliq)} = <b>${brl(c227)}</b> (RIPI, Decreto 7.212/2010, art. 227).`,
      `Débito = ${brl(s.vendas)} × ${pct(s.vendasAliq)} = <b>${brl(deb)}</b>. O IPI é por fora: soma-se ao preço.`,
      `${brl(deb)} − ${brl(cred)} = <b>${res>=0?"IPI a recolher de "+brl(res):"saldo credor de "+brl(-res)}</b>. Recolhimento até o dia 25 do mês seguinte.`);
  }
  if (k==="ben"){
    if (s.modo==="c52"){ const fat = s.carga/s.aliq, base = R(s.valor*fat), deb = R(base*s.aliq/100), est = s.manter?0:R(s.cred*(1-fat)), cr = R(s.cred-est), res = R(deb-cr);
      rows = [["Base reduzida (vai na NF)",brl(base)],["ICMS destacado",brl(deb)],["Créditos do mês",brl(s.cred)],...(est?[["(−) Estorno proporcional",brl(est)]]:[]),[res>=0?"ICMS a recolher":"Saldo credor",brl(Math.abs(res)),"tot"]];
      P.push(`Fator de redução = carga ${pct(s.carga)} ÷ alíquota ${pct(s.aliq)} = ${pct(R(fat*100))} da base.`,`Base = ${brl(s.valor)} × ${pct(R(fat*100))} = <b>${brl(base)}</b>; ICMS = × ${pct(s.aliq)} = <b>${brl(deb)}</b> (= valor × ${pct(s.carga)}).`,
        s.manter ? "Crédito mantido integralmente (o estado dispensa o estorno, como no gabarito da aula)." : `Estorno proporcional: ${brl(s.cred)} × ${pct(R((1-fat)*100))} = ${brl(est)}.`,`Resultado: <b>${brl(Math.abs(res))}</b>.`); }
    else if (s.modo==="c100"){ const base = R(s.valor*(1-s.red/100)), deb = R(base*s.aliq/100), est = s.estorno?R(s.cred*s.red/100):0, res = R(deb+est-s.cred);
      rows = [["Base reduzida",brl(base)],["(+) ICMS da saída",brl(deb)],["(+) Estorno de crédito",brl(est)],["(=) Total de débitos",brl(R(deb+est)),"sub"],["(−) Créditos escriturados",brl(s.cred)],[res>=0?"ICMS a recolher":"Saldo credor",brl(Math.abs(res)),"tot"]];
      P.push(`Base = ${brl(s.valor)} × (1 − ${pct(s.red)}) = <b>${brl(base)}</b>; ICMS = × ${pct(s.aliq)} = <b>${brl(deb)}</b>.`,
        s.estorno ? `Estorno proporcional à redução: ${brl(s.cred)} × ${pct(s.red)} = <b>${brl(est)}</b>, lançado do lado dos débitos.` : "Sem estorno: o estado dispensou (cláusula do convênio).",
        `Apuração: ${brl(R(deb+est))} − ${brl(s.cred)} = <b>${res>=0?"a recolher "+brl(res):"saldo credor "+brl(-res)}</b>.`); }
    else { const deb = R(s.receita*s.aliq/100), pres = R(deb*0.2), opt = R(deb-pres), real = R(deb-s.creditos), vale = pres > s.creditos;
      rows = [["ICMS devido",brl(deb)],["Crédito presumido de 20%",brl(pres)],["A recolher com o Conv. 106/96",brl(opt),"tot"],["A recolher com créditos reais",brl(real)],["Melhor opção",vale?"Crédito presumido":"Créditos reais","sub"]];
      P.push(`ICMS = ${brl(s.receita)} × ${pct(s.aliq)} = <b>${brl(deb)}</b>.`,`Crédito presumido = 20% × ${brl(deb)} = <b>${brl(pres)}</b> → a recolher ${brl(opt)} (carga ${pct(s.receita?opt/s.receita*100:0)}).`,
        `Com créditos reais de ${brl(s.creditos)}: a recolher ${brl(real)}. O presumido compensa enquanto os créditos reais ficarem abaixo de ${brl(pres)}.`); }
  }
  if (k==="preco"){
    const tot = s.icms+s.pis+s.cof+s.desp+s.lucro, ok = tot<100, pr = ok ? R(s.custo/(1-tot/100)) : 0;
    const part = p => R(pr*p/100);
    rows = ok ? [["Preço de venda",brl(pr),"tot"],["ICMS",brl(part(s.icms))],["PIS",brl(part(s.pis))],["Cofins",brl(part(s.cof))],["Despesas variáveis",brl(part(s.desp))],["Lucro",brl(part(s.lucro))],["Custo / líquido",brl(s.custo)],["Markup multiplicador",num(pr/(s.custo||1),4)+"×"]]
      : [["Soma dos percentuais","precisa ser menor que 100%"]];
    if (ok) P.push(`Soma dos percentuais sobre o preço = ${pct(tot)}.`,`Divisor = 1 − ${pct(tot)} = ${num(1-tot/100,4)}.`,`Preço = ${brl(s.custo)} ÷ ${num(1-tot/100,4)} = <b>${brl(pr)}</b>. Conferência: ${brl(pr)} − tributos, despesas e lucro = ${brl(s.custo)}.`);
    alerta = "No Simples, troque ICMS, PIS e Cofins pela alíquota efetiva do DAS (use o Simulador da Vital para calcular).";
  }
  return {rows, P, alerta};
}

function pintar(){
  const r = calc(atual);
  document.getElementById("cRes").innerHTML = `<div class="${treino?"oculto":""}" id="cResIn">${tabela(r.rows)}</div>
    ${treino?`<button class="btn primary" id="cRevela" type="button">👀 Revelar resultado</button>`:""}
    ${r.alerta?`<p class="note">⚠️ ${r.alerta}</p>`:""}
    <details ${treino?"":"open"}><summary>📖 Passo a passo</summary><ol class="passos">${r.P.map(x=>`<li>${x}</li>`).join("")}</ol></details>`;
  const b = document.getElementById("cRevela"); if (b) b.onclick = () => { document.getElementById("cResIn").classList.remove("oculto"); b.remove(); };
}

function montar(){
  const el = document.getElementById("v-calc");
  if (atual==="iob") return montarIOB(el);
  el.innerHTML = `
    <div class="stack" style="gap:6px"><span class="eyebrow">Ferramentas da Vital</span><h1>🧮 Calculadoras tributárias</h1>
      <p class="muted">Feitas a partir das aulas do MBA: servem para estudar (passo a passo e modo treino) e para o dia a dia com clientes. Confira sempre a alíquota na TIPI, na TEC e no RICMS do estado.</p></div>
    <div class="ctabs" role="tablist">${VIS().map(([k,c])=>`<button class="btn ${k===atual?"primary":""}" data-calc="${k}" role="tab" aria-selected="${k===atual}">${c.t}</button>`).join("")}</div>
    <div class="cgrid">
      <div class="card stack"><div><h2>${CALCS[atual].t}</h2><p class="note">${CALCS[atual].d}</p></div>
        <div class="stack" id="cForm">${form(atual)}</div>
        <div class="row"><button class="btn sm" id="cEx" type="button">📚 Exemplo da aula</button>${chk("treino","🎯 Modo treino: calcular antes de ver",treino)}</div></div>
      <div class="card stack" id="cRes" aria-live="polite"></div>
    </div>`;
  const F = document.getElementById("cForm");
  F.addEventListener("input", e => { const k=e.target.dataset.k; if(!k) return; const s=st[atual];
    s[k] = e.target.type==="checkbox" ? e.target.checked : (e.target.tagName==="SELECT" ? e.target.value : (parseFloat(e.target.value)||0));
    if (e.target.tagName==="SELECT"||e.target.type==="checkbox") montar(); else pintar(); });
  F.addEventListener("click", e => { const m=e.target.closest("[data-modo]"); if(m){ st.icms.modo=m.dataset.modo; montar(); return; }
    const bm=e.target.closest("[data-bmodo]"); if(bm){ st.ben={...st.ben,modo:bm.dataset.bmodo,...EXB[bm.dataset.bmodo]}; montar(); return; }
    const p=e.target.closest("[data-preset]"); if(p){ const [a,b]=p.dataset.preset.split(",").map(Number); st.preco.pis=a; st.preco.cof=b; montar(); } });
  el.querySelectorAll("[data-calc]").forEach(b=>b.onclick=()=>{ atual=b.dataset.calc; montar(); });
  document.getElementById("cEx").onclick = () => { if (atual==="ben") { st.ben={...st.ben,...EXB[st.ben.modo]}; montar(); return; } const modo = st.icms.modo; st[atual] = {...EX[atual]}; if (atual==="icms") { st.icms.modo = modo; if (modo==="st") st.icms.valor = 1000; } montar(); };
  document.getElementById("c_treino").onchange = e => { treino = e.target.checked; pintar(); };
  pintar();
}
/* ---------- IOB × Claude ---------- */
const RES = {pendente:["⏳ Pendente",""],iguais:["✅ Iguais","ok"],iob:["📘 IOB acertou","al"],claude:["🤖 Claude acertou","al"],ambos_erram:["❌ Os dois erraram","er"],inconclusivo:["❔ Inconclusivo",""]};
let IOB = [], iobErro = "";
const escH = t => String(t??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
async function carregarIOB(){ try{ const {data,error} = await sb.from("aca_iob").select("*").order("data",{ascending:false}).order("criado_em",{ascending:false}); if(error) throw error; IOB=data||[]; iobErro=""; }catch(e){ iobErro = "Não consegui carregar o registro: "+(e.message||e); } }
function tabsHTML(){ return `<div class="ctabs" role="tablist">${VIS().map(([k,c])=>`<button class="btn ${k===atual?"primary":""}" data-calc="${k}" role="tab" aria-selected="${k===atual}">${c.t}</button>`).join("")}</div>`; }
async function montarIOB(el){
  el.innerHTML = `<div class="stack" style="gap:6px"><span class="eyebrow">Ferramentas da Vital</span><h1>🧮 Calculadoras tributárias</h1></div>${tabsHTML()}<p class="muted">Carregando…</p>`;
  el.querySelectorAll("[data-calc]").forEach(b=>b.onclick=()=>{ atual=b.dataset.calc; montar(); });
  await carregarIOB(); if (atual!=="iob") return;
  const fech = IOB.filter(x=>x.resultado!=="pendente"), n=fech.length, c = r => fech.filter(x=>x.resultado===r).length;
  const pc = v => n ? Math.round(v/n*100)+"%" : "—";
  const acIOB = c("iguais")+c("iob"), acCl = c("iguais")+c("claude");
  el.innerHTML = `<div class="stack" style="gap:6px"><span class="eyebrow">Ferramentas da Vital</span><h1>🧮 Calculadoras tributárias</h1>
      <p class="muted">Regra da equipe: toda consulta feita na IOB é feita também no Claude. Registre aqui as duas respostas e, depois de conferir na lei, marque quem acertou. Isso mede a exatidão de cada um e embasa a decisão de manter a IOB.</p></div>
    ${tabsHTML()}
    ${iobErro?`<p class="note">⚠️ ${escH(iobErro)}</p>`:""}
    <div class="grid3">
      <div class="card"><div class="note">Consultas registradas</div><div style="font:700 1.6rem var(--display)">${IOB.length}</div><div class="note">${IOB.length-n} pendente(s) de conferência</div></div>
      <div class="card"><div class="note">📘 IOB certa (inclui iguais)</div><div style="font:700 1.6rem var(--display)">${pc(acIOB)}</div><div class="note">${acIOB} de ${n} conferidas</div></div>
      <div class="card"><div class="note">🤖 Claude certo (inclui iguais)</div><div style="font:700 1.6rem var(--display)">${pc(acCl)}</div><div class="note">${acCl} de ${n} · iguais: ${pc(c("iguais"))}</div></div>
    </div>
    <div class="cgrid">
      <form class="card stack" id="iobF"><h2>➕ Nova consulta</h2>
        <div class="grid2"><div class="field"><label for="i_data">Data</label><input id="i_data" type="date" value="${new Date().toISOString().slice(0,10)}"></div>
        <div class="field"><label for="i_tema">Tema</label><input id="i_tema" list="i_temas" placeholder="ICMS, IPI, PIS/Cofins, IRPJ…"><datalist id="i_temas">${["ICMS","ICMS-ST","DIFAL","IPI","PIS/Cofins","IRPJ/CSLL","Simples Nacional","Reforma (IBS/CBS)","Trabalhista","Agro/Produtor rural"].map(t=>`<option>${t}</option>`).join("")}</datalist></div></div>
        <div class="field"><label for="i_perg">Pergunta feita</label><textarea id="i_perg" rows="3" required></textarea></div>
        <div class="field"><label for="i_iob">Resposta da IOB</label><textarea id="i_iob" rows="4"></textarea></div>
        <div class="field"><label for="i_cl">Resposta do Claude</label><textarea id="i_cl" rows="4"></textarea></div>
        <div class="grid2"><div class="field"><label for="i_res">Resultado após conferir na lei</label><select id="i_res">${Object.entries(RES).map(([k,[l]])=>`<option value="${k}">${l}</option>`).join("")}</select></div>
        <div class="field"><label for="i_obs">Fonte conferida / observação</label><input id="i_obs" placeholder="Ex.: RCTE art. 65, IV"></div></div>
        <button class="btn primary" type="submit">Salvar consulta</button></form>
      <div class="card stack"><h2>📋 Histórico</h2>${IOB.length ? IOB.map(x=>`<details class="iobi"><summary>${RES[x.resultado]?.[0]||x.resultado} · ${escH(x.tema||"Sem tema")} · ${x.data.split("-").reverse().join("/")}</summary>
          <p><b>Pergunta:</b> ${escH(x.pergunta)}</p><p><b>IOB:</b> ${escH(x.resp_iob||"—")}</p><p><b>Claude:</b> ${escH(x.resp_claude||"—")}</p>${x.obs?`<p class="note">📌 ${escH(x.obs)}</p>`:""}
          <div class="row"><select data-iobres="${x.id}">${Object.entries(RES).map(([k,[l]])=>`<option value="${k}" ${k===x.resultado?"selected":""}>${l}</option>`).join("")}</select></div></details>`).join("") : `<p class="note">Nenhuma consulta registrada ainda.</p>`}</div>
    </div>`;
  el.querySelectorAll("[data-calc]").forEach(b=>b.onclick=()=>{ atual=b.dataset.calc; montar(); });
  const v = id => document.getElementById(id).value.trim();
  document.getElementById("iobF").onsubmit = async e => { e.preventDefault(); if(!v("i_perg")) return;
    const {error} = await sb.from("aca_iob").insert({data:v("i_data")||undefined, tema:v("i_tema")||null, pergunta:v("i_perg"), resp_iob:v("i_iob")||null, resp_claude:v("i_cl")||null, resultado:v("i_res"), obs:v("i_obs")||null});
    if (error) { alert("Não foi possível salvar: "+error.message); return; } montarIOB(el); };
  el.querySelectorAll("[data-iobres]").forEach(s=>s.onchange=async()=>{ const {error} = await sb.from("aca_iob").update({resultado:s.value}).eq("id",s.dataset.iobres); if(error) alert(error.message); else montarIOB(el); });
}
window.renderCalc = montar;
})();
