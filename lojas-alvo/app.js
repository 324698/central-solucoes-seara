/* Lojas Alvo · Seara — front-end estático (HTML + JS puro) */
(function(){
"use strict";
const CFG = window.CFG;
const FIELDS = ['rede','nome_cliente','endereco','bairro','cidade','uf','regional','coordenador','supervisor','cnpj','cod_loja','qlp_medio','atendimento','loja_alvo','produtividade','acao','volume','loja_mais','agp','ruptura','qtd_ponto_extra','canal','canal_de_venda','score_receptora','score_doadora'];

/* ---------- helpers ---------- */
const $ = (s,el)=> (el||document).querySelector(s);
const $$ = (s,el)=> Array.from((el||document).querySelectorAll(s));
const esc = v => String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nf0 = new Intl.NumberFormat('pt-BR',{maximumFractionDigits:0});
const nf1 = new Intl.NumberFormat('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1});
const int = v => v==null||isNaN(v)?'–':nf0.format(v);
const d1  = v => v==null||isNaN(v)?'–':nf1.format(v);
const pct = v => v==null||isNaN(v)?'–':nf0.format(v*100)+'%';
function toast(msg){const t=document.createElement('div');t.className='toast';t.textContent=msg;document.body.appendChild(t);setTimeout(()=>t.remove(),4200)}
const TONE = {HIGH:'#2E7D4F',MEDIUM:'#D69E2E',LOW:'#C8102E'};
const VOLS = ['HIGH','MEDIUM','LOW'], SHARES=['HIGH','MEDIUM','LOW'];
const PT = {HIGH:'Alto',MEDIUM:'Médio',LOW:'Baixo'};
const SHARE_NAME = {HIGH:'Benchmark',MEDIUM:'Média',LOW:'Oportunidade'};
const tagCls = a => 't-'+String(a||'').split(' ')[0];
const tag = (a,n)=> `<span class="tag ${tagCls(a)}">${esc(a)}${n!=null?' · '+int(n):''}</span>`;

/* ---------- estado ---------- */
const S = { rows:[], fr:[], f:{}, q:'', view:'raiox', sort:{k:'volume',d:-1}, page:0, meta:{}, metaOnline:false, plan:{tab:'mov',reg:''}, manual:[], block:{o:{},d:{}}, draft:null, formOpen:false, byKey:{}, hm:{row:'regional',metric:'n'}, cell:null };
const FILTERS = [
  {k:'regional',l:'Regional'},{k:'uf',l:'UF'},{k:'rede',l:'Rede'},{k:'coordenador',l:'Coordenador'},
  {k:'supervisor',l:'Supervisor'},{k:'loja_alvo',l:'Cluster (tamanho × share)'},{k:'acao',l:'Ação'},
  {k:'atendimento',l:'Atendimento'},{k:'canal_de_venda',l:'Canal de venda'}
];
const lab = (k,v)=> (k==='canal_de_venda' && (v==='0'||v==='')) ? '(sem canal)' : (v===''?'(vazio)':v);

/* ---------- carga de dados ---------- */
async function fetchT(url,opt,ms){const c=new AbortController();const t=setTimeout(()=>c.abort(),ms);try{return await fetch(url,Object.assign({},opt,{signal:c.signal}))}finally{clearTimeout(t)}}
async function fromSupabase(){
  const H={apikey:CFG.supabaseKey,Authorization:'Bearer '+CFG.supabaseKey};
  const sel=FIELDS.join(',');
  const offs=[0,1000,2000,3000,4000,5000,6000,7000,8000,9000,10000];
  const res=await Promise.all(offs.map(o=>fetchT(`${CFG.supabaseUrl}/rest/v1/${CFG.tabela}?select=${sel}&order=id&limit=1000&offset=${o}`,{headers:H},25000).then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.json()})));
  const rows=res.flat();
  if(rows.length<1000) throw new Error('base vazia');
  return rows;
}
async function fromLocal(){
  const r=await fetchT('data.json',{},30000); const j=await r.json();
  return j.rows.map(a=>{const o={};j.cols.forEach((c,i)=>o[c]=a[i]);return o});
}
async function loadData(){
  let rows=null, origem='';
  if(!CFG.somenteLocal){ try{ rows=await fromSupabase(); origem='Supabase'; }catch(e){ console.warn('Supabase indisponível, usando data.json',e); } }
  if(!rows){ rows=await fromLocal(); origem='data.json (cópia local)'; }
  rows.forEach(r=>{
    ['qlp_medio','produtividade','volume','loja_mais','agp','ruptura','qtd_ponto_extra','score_receptora','score_doadora'].forEach(k=>{ if(r[k]!=null) r[k]=+r[k]; });
    if(r.cnpj!=null && /^\d+$/.test(String(r.cnpj)) && String(r.cnpj).length<14) r.cnpj=String(r.cnpj).padStart(14,'0');
    r._k=(r.cnpj||'')+'|'+(r.cod_loja||'')+'|'+(r.nome_cliente||'');
    r._s=[r.nome_cliente,r.rede,r.cidade,r.cnpj,r.cod_loja,r.endereco,r.bairro].join(' ').toLowerCase();
  });
  S.rows=rows; S.origem=origem; S.byKey={}; rows.forEach(r=>{S.byKey[r._k]=r;});
}
async function loadMeta(){
  let ok=false;
  if(!CFG.somenteLocal){
    try{
      const r=await fetchT(`${CFG.supabaseUrl}/rest/v1/${CFG.tabelaMeta}?select=regional,corte_solicitado`,{headers:{apikey:CFG.supabaseKey,Authorization:'Bearer '+CFG.supabaseKey}},12000);
      if(r.ok){ (await r.json()).forEach(x=>S.meta[x.regional]=+x.corte_solicitado); ok=true; }
    }catch(e){}
  }
  S.metaOnline=ok;
  if(!ok){ try{ Object.assign(S.meta,JSON.parse(localStorage.getItem('lojas_alvo_meta')||'{}')); }catch(e){} }
}
async function saveMeta(reg,val){
  S.meta[reg]=val;
  try{ localStorage.setItem('lojas_alvo_meta',JSON.stringify(S.meta)); }catch(e){}
  if(CFG.somenteLocal) return;
  try{
    const r=await fetchT(`${CFG.supabaseUrl}/rest/v1/${CFG.tabelaMeta}?on_conflict=regional`,{method:'POST',headers:{apikey:CFG.supabaseKey,Authorization:'Bearer '+CFG.supabaseKey,'Content-Type':'application/json',Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify([{regional:reg,corte_solicitado:val,updated_at:new Date().toISOString()}])},12000);
    if(!r.ok) throw new Error(r.status);
    S.metaOnline=true;
  }catch(e){ S.metaOnline=false; toast('Não consegui gravar no banco; a meta ficou salva só neste navegador.'); }
}

/* ---------- filtros ---------- */
function applyFilters(){
  const q=S.q.trim().toLowerCase();
  const act=Object.keys(S.f).filter(k=>S.f[k]&&S.f[k].size);
  S.fr=S.rows.filter(r=>{
    for(const k of act){ if(!S.f[k].has(String(r[k]==null?'':r[k]))) return false; }
    return !q || r._s.indexOf(q)>=0;
  });
  S.page=0; S.cell=null;
  const nAct=act.length+(q?1:0);
  $('#cnt').innerHTML=`<b>${int(S.fr.length)}</b> de ${int(S.rows.length)} lojas`;
  $('#clr').style.display=nAct?'':'none';
  FILTERS.forEach(f=>{
    const b=$('#fb-'+f.k+' > button'); const n=S.f[f.k]?S.f[f.k].size:0;
    b.className=n?'act':''; b.innerHTML=`${esc(f.l)} ${n?`<span class="n">${n}</span>`:'▾'}`;
  });
}
function buildFilters(){
  const box=$('#filters'); box.innerHTML='';
  FILTERS.forEach(f=>{
    let cnt={}, vals=[];
    const sortVals=()=>{ vals.sort((a,b)=> f.k==='loja_alvo'||f.k==='acao' ? a.localeCompare(b) : lab(f.k,a).localeCompare(lab(f.k,b),'pt-BR')); };
    // opções em cascata: conta só as lojas que passam pelos OUTROS filtros (e pela busca)
    const calc=()=>{ cnt={}; const q=S.q.trim().toLowerCase(); const oth=Object.keys(S.f).filter(k=>k!==f.k&&S.f[k]&&S.f[k].size);
      S.rows.forEach(r=>{ for(const k of oth){ if(!S.f[k].has(String(r[k]==null?'':r[k]))) return; } if(q&&r._s.indexOf(q)<0) return; const v=String(r[f.k]==null?'':r[f.k]); cnt[v]=(cnt[v]||0)+1; });
      (S.f[f.k]?Array.from(S.f[f.k]):[]).forEach(v=>{ if(!(v in cnt)) cnt[v]=0; });
      vals=Object.keys(cnt); sortVals(); };
    calc();
    const wrap=document.createElement('div'); wrap.className='fb'; wrap.id='fb-'+f.k;
    wrap.innerHTML=`<button type="button">${esc(f.l)} ▾</button><div class="pop"><input type="search" placeholder="Buscar…"><div class="opts"></div><div class="acts"><button type="button" data-a="clr">Limpar</button><button type="button" data-a="ok">OK</button></div></div>`;
    const pop=$('.pop',wrap), opts=$('.opts',wrap), inp=$('input',wrap);
    const draw=()=>{
      calc(); const t=inp.value.toLowerCase(); const cur=S.f[f.k]||new Set();
      opts.innerHTML=vals.filter(v=>lab(f.k,v).toLowerCase().includes(t)).slice(0,400).map(v=>`<label><input type="checkbox" value="${esc(v)}" ${cur.has(v)?'checked':''}> ${esc(lab(f.k,v))}<span class="c">${int(cnt[v])}</span></label>`).join('')||'<div style="padding:8px;color:#6B7280">Nada encontrado</div>';
    };
    $('button',wrap).addEventListener('click',e=>{ const was=pop.classList.contains('open'); closePops(); if(!was){pop.classList.add('open');inp.value='';draw();inp.focus();} e.stopPropagation(); });
    inp.addEventListener('input',draw);
    opts.addEventListener('change',e=>{ const c=e.target; if(!S.f[f.k]) S.f[f.k]=new Set(); c.checked?S.f[f.k].add(c.value):S.f[f.k].delete(c.value); refresh(); });
    $('.acts',wrap).addEventListener('click',e=>{ const a=e.target.dataset.a; if(a==='clr'){S.f[f.k]=new Set();draw();refresh();} if(a==='ok') pop.classList.remove('open'); });
    pop.addEventListener('click',e=>e.stopPropagation());
    box.appendChild(wrap);
  });
  const s=document.createElement('input'); s.type='search'; s.className='search'; s.placeholder='Buscar loja, cidade, CNPJ, código…'; s.id='q';
  let tm; s.addEventListener('input',()=>{clearTimeout(tm);tm=setTimeout(()=>{S.q=s.value;refresh();},220)});
  box.appendChild(s);
  const c=document.createElement('button'); c.className='clear'; c.id='clr'; c.type='button'; c.textContent='Limpar filtros'; c.style.display='none';
  c.addEventListener('click',()=>{S.f={};S.q='';s.value='';refresh();});
  box.appendChild(c);
  const n=document.createElement('div'); n.className='count'; n.id='cnt'; box.appendChild(n);
  document.addEventListener('click',closePops);
}
function closePops(){ $$('.pop.open').forEach(p=>p.classList.remove('open')); }
function setFilter(k,vals){ S.f[k]=new Set(vals); refresh(); }
function refresh(){ applyFilters(); render(); }

/* ---------- agregação ---------- */
function agg(rs){
  const o={n:rs.length,at:0,prom:0,sv:0,nv:0,sr:0,nr:0,sa:0,na:0,sl:0,nl:0,sp:0,np:0,acoes:{}};
  for(const r of rs){
    if(r.atendimento==='SIM') o.at++;
    if(r.qlp_medio!=null) o.prom+=r.qlp_medio;
    if(r.volume!=null){o.sv+=r.volume;o.nv++}
    if(r.ruptura!=null){o.sr+=r.ruptura;o.nr++}
    if(r.agp!=null){o.sa+=r.agp;o.na++}
    if(r.loja_mais!=null){o.sl+=r.loja_mais;o.nl++}
    if(r.qtd_ponto_extra!=null){o.sp+=r.qtd_ponto_extra;o.np++}
    o.acoes[r.acao]=(o.acoes[r.acao]||0)+1;
  }
  o.nao=o.n-o.at; o.pa=o.n?o.at/o.n:null;
  o.vol=o.nv?o.sv/o.nv:null; o.rup=o.nr?o.sr/o.nr:null; o.agp=o.na?o.sa/o.na:null; o.lj=o.nl?o.sl/o.nl:null; o.pe=o.np?o.sp/o.np:null;
  return o;
}
function byClass(rs){ const m={}; rs.forEach(r=>{(m[r.loja_alvo]=m[r.loja_alvo]||[]).push(r)}); return m; }
function topAcoes(a,max){ return Object.entries(a).sort((x,y)=>y[1]-x[1]).slice(0,max||3).map(([k,v])=>tag(k,v)).join(''); }
function goClass(key){ setFilter('loja_alvo',[key]); location.hash='mapa'; }

/* ---------- textos de apoio (linguagem simples) ---------- */
const IMP = {HIGH:'grande',MEDIUM:'média',LOW:'pequena'};
const SHR = {HIGH:'Seara forte',MEDIUM:'Seara intermediária',LOW:'Seara fraca'};
const nomeCluster = k => { if(k==='NÃO ALVO') return 'Fora da lista alvo'; const p=k.split(' '); return `Loja ${IMP[p[0]]} · ${SHR[p[1]]}`; };
const WHO_M = '<span class="who m" title="Informação do estudo Nielsen / mercado">Mercado</span>';
const WHO_S = '<span class="who s" title="Informação medida pela Seara">Seara</span>';
const ACAO_HELP = {
  'PROTEGER MARKET SHARE':'Loja com promotor onde a Seara já é forte. Missão: manter o que já foi conquistado.',
  'EVOLUIR MARKET SHARE':'Loja com promotor onde a Seara tem share intermediário. Missão: crescer até o nível forte.',
  'CONQUISTAR MARKET SHARE':'Loja com promotor onde a Seara ainda é fraca. Missão: ganhar participação. É a maior oportunidade.',
  'PRIORIZAR ATENDIMENTO':'Loja importante que ainda não tem promotor. Missão: colocar promotor aqui primeiro.',
  'REVISAR NÃO ALOCAÇÃO':'Loja alvo de menor prioridade e sem promotor. Missão: avaliar se vale alocar promotor.',
  'PROTEGER ALOCAÇÃO':'Loja fora da lista alvo, mas que opera bem (execução, ruptura, volume). Missão: manter o promotor.',
  'REVISAR ALOCAÇÃO':'Loja fora da lista alvo, com promotor, que não opera bem. Missão: avaliar tirar o promotor (candidata à realocação).'
};
function helpBox(id,titulo,html){
  let open=true; try{ if(localStorage.getItem('help_'+id)==='0') open=false; }catch(e){}
  return `<details class="help" data-id="${id}" ${open?'open':''}><summary>💡 ${titulo}</summary><div class="hb">${html}</div></details>`;
}

/* ---------- views ---------- */
function viewRaioX(){
  const cls=byClass(S.fr), tot=agg(S.fr);
  const alvo=S.fr.filter(r=>r.loja_alvo!=='NÃO ALVO'), aa=agg(alvo), na=agg(cls['NÃO ALVO']||[]);
  let h=`<h1>RAIO X</h1><p class="sub">Onde estão as lojas importantes e quantas já têm promotor da Seara.</p>
  ${helpBox('raiox','Como ler esta tela (1 minuto)',`
   <p>A lista de lojas veio da <b>Nielsen</b> e cada loja foi colocada num <b>grupo (cluster)</b> que combina duas informações ${WHO_M}:</p>
   <ul><li><b>Colunas → tamanho da loja para o mercado:</b> quanto a loja vende de tudo no mercado. Loja <b>grande</b>, <b>média</b> ou <b>pequena</b>.</li>
   <li><b>Linhas ↓ força da Seara na loja:</b> o share (participação) da Seara. Seara <b>forte</b>, <b>intermediária</b> ou <b>fraca</b>.</li></ul>
   <p><b>Exemplo:</b> a caixa “Loja grande · Seara fraca” reúne lojas muito importantes onde a Seara ainda vende pouco. É onde mais vale conquistar share.</p>
   <p>Dentro de cada caixa: quantas lojas existem, quantas <b>já têm promotor</b> da Seara, o <b>volume médio</b> ${WHO_S} e a <b>ruptura</b> ${WHO_S}. As etiquetas coloridas dizem <b>o que fazer</b> (legenda no fim da página). <b>Clique numa caixa</b> para abrir a lista dessas lojas.</p>`)}
  <div class="kpis">
    <div class="kpi"><div class="l">Lojas na base</div><div class="v">${int(tot.n)}</div><div class="s">${int(tot.at)} já têm promotor (${pct(tot.pa)})</div></div>
    <div class="kpi"><div class="l">Lojas alvo</div><div class="v">${int(aa.n)}</div><div class="s">prioridade da Nielsen · ${int(aa.at)} com promotor (${pct(aa.pa)}) · ${int(aa.nao)} sem promotor</div></div>
    <div class="kpi"><div class="l">Lojas fora da lista alvo</div><div class="v">${int(na.n)}</div><div class="s">${int(na.at)} com promotor · ${int(na.prom)} promotores usados nelas</div></div>
    <div class="kpi"><div class="l">Promotores alocados</div><div class="v">${int(tot.prom)}</div><div class="s">soma do quadro (QLP) nas lojas filtradas</div></div>
  </div>
  <div class="card"><div class="axis">TAMANHO DA LOJA PARA O MERCADO <span class="who m">Mercado</span> →</div>
  <div class="grid3"><div></div>${VOLS.map(v=>`<div class="hd">Loja ${IMP[v]}<small>${v}</small></div>`).join('')}`;
  SHARES.forEach(s=>{
    h+=`<div class="rowh">${SHR[s]}<small>share ${PT[s].toLowerCase()} · ${SHARE_NAME[s]}</small></div>`;
    VOLS.forEach(v=>{
      const key=v+' '+s, a=agg(cls[key]||[]);
      h+=`<div class="cell" style="--tone:${TONE[s]}" data-k="${key}" title="Clique para ver estas lojas no Mapa da Mina">
        <div class="t">${nomeCluster(key)} <span class="code">${key}</span></div>
        <div class="big">${int(a.n)} <small>lojas</small></div>
        <div class="row"><span><b>${int(a.at)}</b> com promotor</span><b>${pct(a.pa)}</b></div>
        <div class="bar"><i style="width:${(a.pa||0)*100}%"></i></div>
        <div class="row mut"><span>Volume Seara médio ${WHO_S}</span><b>${int(a.vol)}</b></div>
        <div class="row mut"><span>Ruptura média ${WHO_S}</span><b>${pct(a.rup)}</b></div>
        <div>${topAcoes(a.acoes,2)}</div></div>`;
    });
  });
  h+=`</div><div class="axisl">↓ FORÇA DA SEARA NA LOJA (share) <span class="who m">Mercado</span></div></div>
  <div class="two">
    <div class="card"><h3 style="margin-top:0">Quantas lojas têm promotor, por regional</h3><p class="mut" style="margin:0 0 8px">A barra inteira é o total de lojas da regional. A parte <span style="color:#2E7D4F"><b>verde</b></span> são as lojas com promotor e a <span style="color:#C98A93"><b>rosa</b></span>, as sem promotor.</p><div class="hbars" id="regbars"></div></div>
    <div class="card"><h3 style="margin-top:0">O que cada ação significa</h3><p class="mut" style="margin:0 0 8px">Quantidade de lojas em cada ação, com a missão de cada uma.</p><div id="acbars"></div>
      <h3>Lojas fora da lista alvo</h3>
      <div class="cell" style="--tone:#6B7280;cursor:pointer" data-k="NÃO ALVO"><div class="big">${int(na.n)} <small>lojas</small></div><div class="row"><span><b>${int(na.at)}</b> com promotor</span><b>${pct(na.pa)}</b></div><p class="mut" style="margin:6px 0 0;font-size:12px">Não estão na lista de prioridade da Nielsen. Algumas operam bem (manter) e outras não (rever o promotor).</p><div>${topAcoes(na.acoes,3)}</div></div>
    </div>
  </div>`;
  $('#app').innerHTML=h;
  $$('.cell[data-k]').forEach(c=>c.addEventListener('click',()=>goClass(c.dataset.k)));
  const rg={}; S.fr.forEach(r=>{const k=r.regional||'(sem regional)';(rg[k]=rg[k]||[]).push(r)});
  const rows=Object.entries(rg).map(([k,v])=>[k,agg(v)]).sort((a,b)=>b[1].n-a[1].n); const mx=Math.max(1,...rows.map(r=>r[1].n));
  $('#regbars').innerHTML=rows.map(([k,a])=>`<div class="r"><span>${esc(k)}</span><div class="b" style="width:${a.n/mx*100}%;min-width:4px"><i style="width:${a.pa*100}%;background:#2E7D4F"></i><i style="flex:1;background:#E3B7BD"></i></div><span class="v">${int(a.n)} lojas · ${pct(a.pa)}</span></div>`).join('');
  const ac=Object.entries(tot.acoes).sort((a,b)=>b[1]-a[1]);
  $('#acbars').innerHTML=ac.map(([k,n])=>`<div class="acrow"><div>${tag(k)} <b>${int(n)}</b> lojas</div><div class="mut">${esc(ACAO_HELP[k]||'')}</div></div>`).join('');
}

function viewScorecard(){
  const cls=byClass(S.fr), tot=agg(S.fr), alvo=agg(S.fr.filter(r=>r.loja_alvo!=='NÃO ALVO'));
  const card=(key,tone)=>{
    const a=agg(cls[key]||[]);
    return `<div class="sc" style="--tone:${tone}" data-k="${key}" title="Clique para ver estas lojas no Mapa da Mina"><h3>${nomeCluster(key)}<small>${key==='NÃO ALVO'?'':key}</small></h3>
      <table>
        <tr><td colspan="2" class="sec">Promotores</td></tr>
        <tr><td>Lojas no grupo</td><td>${int(a.n)}</td></tr>
        <tr><td>Com promotor</td><td>${int(a.at)}</td></tr>
        <tr><td>Sem promotor</td><td>${int(a.nao)}</td></tr>
        <tr><td>Promotores alocados (QLP)</td><td>${int(a.prom)}</td></tr>
        <tr><td colspan="2" style="border:0"><div class="bar"><i style="width:${(a.pa||0)*100}%"></i></div><div style="font-size:12px;color:#6B7280">${pct(a.pa)} das lojas têm promotor</div></td></tr>
        <tr><td colspan="2" class="sec">Volume ${WHO_S}</td></tr>
        <tr><td>Volume médio por loja (lojas com dado)</td><td>${int(a.vol)}</td></tr>
        <tr><td colspan="2" class="sec">Como a loja executa ${WHO_S}</td></tr>
        <tr><td>Ruptura média (falta do mix ideal)</td><td>${pct(a.rup)}</td></tr>
        <tr><td>Nota de auditoria (AGP)</td><td>${d1(a.agp)}</td></tr>
        <tr><td>Nota Loja +</td><td>${d1(a.lj)}</td></tr>
        <tr><td colspan="2" class="sec">Programas ${WHO_S}</td></tr>
        <tr><td>Pontos extras por loja (média)</td><td>${d1(a.pe)}</td></tr>
      </table><div style="margin-top:6px">${topAcoes(a.acoes,2)}</div></div>`;
  };
  let h=`<h1>Scorecard Executivo</h1><p class="sub">Resumo para apresentar: as mesmas 9 caixas do RAIO X, agora com os detalhes de cada grupo de lojas.</p>
  <div class="kpis">
    <div class="kpi"><div class="l">Lojas na base</div><div class="v">${int(tot.n)}</div><div class="s">${int(alvo.n)} alvo + ${int(tot.n-alvo.n)} fora da lista</div></div>
    <div class="kpi"><div class="l">Lojas alvo com promotor</div><div class="v">${pct(alvo.pa)}</div><div class="s">${int(alvo.at)} de ${int(alvo.n)} lojas alvo</div></div>
    <div class="kpi"><div class="l">Promotores alocados</div><div class="v">${int(tot.prom)}</div><div class="s">soma do quadro (QLP)</div></div>
    <div class="kpi"><div class="l">Volume médio por loja</div><div class="v">${int(tot.vol)}</div><div class="s">${WHO_S} · média das lojas com dado</div></div>
    <div class="kpi"><div class="l">Ruptura média</div><div class="v">${pct(tot.rup)}</div><div class="s">${WHO_S} · quanto menor, melhor</div></div>
  </div>`;
  SHARES.forEach(s=>{
    h+=`<h3 style="margin:16px 0 8px;color:#C2410C">${SHR[s]} <span class="mut" style="font-weight:500">· share ${PT[s].toLowerCase()} (${SHARE_NAME[s]})</span></h3><div class="sc-grid">`;
    VOLS.forEach(v=> h+=card(v+' '+s, TONE[s]));
    h+='</div>';
  });
  h+=`<h3 style="margin:16px 0 8px;color:#C2410C">Lojas fora da lista alvo <span class="mut" style="font-weight:500">· não estão na lista de prioridade da Nielsen</span></h3><div class="sc-grid">${card('NÃO ALVO','#6B7280')}</div>`;
  $('#app').innerHTML=h;
  $$('.sc').forEach(c=>c.addEventListener('click',()=>goClass(c.dataset.k)));
}

/* ----- Mapa da Mina ----- */
const COLS=[
  {k:'rede',l:'Rede',h:'Rede / bandeira do cliente'},{k:'nome_cliente',l:'Nome cliente',h:'Nome da loja'},{k:'endereco',l:'Endereço',hide:1},{k:'bairro',l:'Bairro',hide:1},{k:'cidade',l:'Cidade'},{k:'uf',l:'UF'},
  {k:'regional',l:'Regional'},{k:'coordenador',l:'Coordenador'},{k:'supervisor',l:'Supervisor'},{k:'cnpj',l:'CNPJ'},{k:'cod_loja',l:'Cód. loja'},
  {k:'qlp_medio',l:'Promotores (QLP)',t:'d1',h:'Promotores alocados na loja (quadro médio)'},{k:'atendimento',l:'Tem promotor?',h:'SIM = a loja é atendida por promotor da Seara'},
  {k:'loja_alvo',l:'Cluster Nielsen',h:'Grupo da loja: tamanho para o mercado × força da Seara (Nielsen)'},{k:'acao',l:'Ação',h:'O que fazer com a loja (veja a tela Como Funciona)'},
  {k:'produtividade',l:'Produtividade promotor',t:'pct',h:'Produtividade do promotor na loja (100% = meta)'},{k:'volume',l:'Volume Seara (ago)',t:'int',h:'Volume da Seara na loja no mês'},{k:'loja_mais',l:'Nota Loja +',t:'d1',h:'Pontos da avaliação Loja +'},{k:'agp',l:'Nota auditoria (AGP)',t:'d1',h:'Pontos da auditoria de execução'},
  {k:'ruptura',l:'Ruptura',t:'pct',h:'Quanto do mix ideal está faltando (menor é melhor)'},{k:'qtd_ponto_extra',l:'Pontos extras',t:'d1',h:'Quantidade de pontos extras na loja'},{k:'canal',l:'Canal',hide:1},{k:'canal_de_venda',l:'Canal de venda'},
  {k:'score_receptora',l:'Score receptora',t:'d1',h:'Quanto a loja merece receber promotor (maior = mais indicada)'},{k:'score_doadora',l:'Score doadora',t:'d1',h:'Quanto a loja pode ceder promotor (maior = mais indicada)'}
];
const cell = (c,r)=>{ const v=r[c.k]; if(v==null||v==='') return '';
  if(c.t==='int')return int(v); if(c.t==='d1')return d1(v); if(c.t==='pct')return pct(v);
  if(c.k==='canal_de_venda')return esc(lab(c.k,v));
  if(c.k==='atendimento') return v==='SIM'?'<span class="pill ok">SIM</span>':'<span class="pill no">NÃO</span>';
  if(c.k==='acao') return tag(v);
  if(c.k==='loja_alvo') return esc(nomeCluster(v))+(v==='NÃO ALVO'?'':` <span class="code">${esc(v)}</span>`);
  return esc(v); };
function sortRows(rs,s){
  const k=s.k, d=s.d;
  return rs.slice().sort((a,b)=>{ const x=a[k],y=b[k]; if(x==null&&y==null)return 0; if(x==null)return 1; if(y==null)return -1; return (typeof x==='number'?x-y:String(x).localeCompare(String(y),'pt-BR'))*d; });
}
/* grade de calor ("batalha naval") */
const CLUSTERS=[]; VOLS.forEach(v=>SHARES.forEach(s=>CLUSTERS.push(v+' '+s)));
const HM_ROWS=[['regional','Regional'],['uf','UF'],['rede','Rede'],['coordenador','Coordenador'],['supervisor','Supervisor']];
const HM_MET=[['n','Nº de lojas'],['pa','% com promotor'],['nao','Lojas sem promotor'],['rup','Ruptura média'],['vol','Volume médio']];
const RAMP={n:['#FFF3D1','#D97706'],nao:['#FDE8EA','#B42318'],pa:['#E6F4EA','#1D6B3F'],rup:['#FDE8EA','#B42318'],vol:['#E3EEF9','#1E4E7E']};
const MET_HELP={n:'Quantas lojas existem em cada encontro de linha e coluna.',pa:'De cada 100 lojas, quantas já têm promotor (verde escuro = mais coberto).',nao:'Lojas sem promotor: onde estão os "buracos" de cobertura (vermelho escuro = mais lojas descobertas).',rup:'Quanto do mix ideal falta na gôndola (vermelho escuro = pior).',vol:'Volume médio da Seara por loja que tem volume informado na base (azul escuro = maior).'};
const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
function ramp(m,t){ const a=hex(RAMP[m][0]),b=hex(RAMP[m][1]); const c=a.map((x,i)=>Math.round(x+(b[i]-x)*t)); return {bg:`rgb(${c})`,fg:t>.55?'#fff':'#1F2933'}; }
function mval(a,m){ return a[m]; }
function mfmt(v,m){ if(v==null||isNaN(v)) return '·'; return (m==='pa'||m==='rup')?pct(v):int(v); }
const UF_POS={RR:[3,0],AP:[5,0],AM:[2,1],PA:[4,1],MA:[5,1],CE:[6,1],RN:[7,1],AC:[1,2],RO:[2,2],MT:[3,2],TO:[4,2],PI:[5,2],PE:[6,2],PB:[7,2],GO:[3,3],DF:[4,3],BA:[5,3],SE:[6,3],AL:[7,3],MS:[3,4],MG:[4,4],ES:[5,4],SP:[4,5],RJ:[5,5],PR:[4,6],SC:[4,7],RS:[4,8]};
function heatGrid(){
  const f=S.hm.row, m=S.hm.metric;
  const key=r=>String(r[f]==null?'':r[f]);
  const g={}; S.fr.forEach(r=>{(g[key(r)]=g[key(r)]||[]).push(r)});
  let keys=Object.keys(g).sort((a,b)=>g[b].length-g[a].length); const total=keys.length;
  const lim=(f==='rede'||f==='supervisor'||f==='coordenador')?20:40; keys=keys.slice(0,lim);
  const colKeys=CLUSTERS.concat(['NÃO ALVO']);
  const data=keys.map(k=>{ const by=byClass(g[k]); return {k,tot:agg(g[k]),cols:colKeys.map(c=>agg(by[c]||[]))}; });
  const all=[]; data.forEach(d=>d.cols.forEach(a=>{ if(a.n>0){ const v=mval(a,m); if(v!=null&&!isNaN(v)) all.push(v); } }));
  const mn=Math.min(...all), mx=Math.max(...all), span=(mx-mn)||1;
  const tOf=v=>(v-mn)/span;
  const letters='ABCDEFGHIJKL';
  let h=`<table class="hm"><thead>
   <tr><th rowspan="3" class="corner">${esc(HM_ROWS.find(x=>x[0]===f)[1])} ↓ &nbsp; cluster →</th>${VOLS.map(v=>`<th colspan="3" class="g">Loja ${IMP[v]}</th>`).join('')}<th rowspan="2" class="g na">Fora da lista alvo</th><th rowspan="2" class="g">Total</th></tr>
   <tr>${VOLS.map(v=>SHARES.map(s=>`<th class="sh" style="border-bottom-color:${TONE[s]}">${SHR[s].replace('Seara ','')}</th>`).join('')).join('')}</tr>
   <tr>${colKeys.map((c,i)=>`<th class="co">${letters[i]}</th>`).join('')}<th class="co">·</th></tr></thead><tbody>`;
  data.forEach((d,ri)=>{
    h+=`<tr><th class="rl"><span class="co">${ri+1}</span> <span class="rn" title="${esc(lab(f,d.k)||'(vazio)')}">${esc(lab(f,d.k)||'(vazio)')}</span></th>`;
    d.cols.forEach((a,ci)=>{
      const v=a.n?mval(a,m):null; const sel=S.cell&&S.cell.f===f&&S.cell.v===d.k&&S.cell.c===colKeys[ci];
      if(v==null||isNaN(v)){ h+=`<td class="hc empty" data-r="${esc(d.k)}" data-c="${colKeys[ci]}">·</td>`; return; }
      const c=ramp(m,tOf(v));
      h+=`<td class="hc ${sel?'sel':''}" style="background:${c.bg};color:${c.fg}" data-r="${esc(d.k)}" data-c="${colKeys[ci]}" title="${letters[ci]}${ri+1} · ${esc(lab(f,d.k))} × ${esc(nomeCluster(colKeys[ci]))}: ${int(a.n)} lojas, ${int(a.at)} com promotor">${mfmt(v,m)}</td>`;
    });
    const tv=mval(d.tot,m); h+=`<td class="hc tot" data-r="${esc(d.k)}" data-c="">${mfmt(tv,m)}</td></tr>`;
  });
  h+=`</tbody></table>`;
  return {html:h,mn,mx,shown:keys.length,total,m};
}
function tileMap(){
  const m=S.hm.metric; const g={}; S.fr.forEach(r=>{const k=r.uf||''; (g[k]=g[k]||[]).push(r)});
  const A={}; Object.keys(g).forEach(k=>A[k]=agg(g[k]));
  const vals=Object.keys(UF_POS).filter(k=>A[k]).map(k=>mval(A[k],m)).filter(v=>v!=null&&!isNaN(v));
  const mn=Math.min(...vals), mx=Math.max(...vals), span=(mx-mn)||1;
  return `<div class="tiles">${Object.keys(UF_POS).map(k=>{ const [c,r]=UF_POS[k]; const a=A[k];
    if(!a) return `<div class="tile off" style="grid-column:${c+1};grid-row:${r+1}"><b>${k}</b></div>`;
    const v=mval(a,m); const col=ramp(m,(v-mn)/span); const sel=S.cell&&S.cell.f==='uf'&&S.cell.v===k&&S.cell.c==null;
    return `<div class="tile ${sel?'sel':''}" data-uf="${k}" style="grid-column:${c+1};grid-row:${r+1};background:${col.bg};color:${col.fg}" title="${k}: ${int(a.n)} lojas, ${int(a.at)} com promotor (${pct(a.pa)})"><b>${k}</b><span>${mfmt(v,m)}</span></div>`; }).join('')}</div>`;
}
function viewMapa(){
  const cellF=r=>{ if(!S.cell) return true; const c=S.cell; if(c.a && r.atendimento!==c.a) return false; if(c.v!=null && String(r[c.f]==null?'':r[c.f])!==c.v) return false; if(c.c && r.loja_alvo!==c.c) return false; return true; };
  const base=S.fr.filter(cellF), K=agg(base);
  const PS=50, rows=sortRows(base,S.sort), pages=Math.max(1,Math.ceil(rows.length/PS)); if(S.page>=pages)S.page=pages-1;
  const cols=COLS.filter(c=>!c.hide), sl=rows.slice(S.page*PS,S.page*PS+PS);
  const hg=heatGrid(), m=S.hm.metric, rampCss=`linear-gradient(90deg,${RAMP[m][0]},${RAMP[m][1]})`;
  const chip=S.cell?`<span class="chip">Mostrando só: <b>${S.cell.v!=null?esc(lab(S.cell.f,S.cell.v)||'(vazio)'):'todas as linhas'}</b>${S.cell.c?' × <b>'+esc(nomeCluster(S.cell.c))+'</b>':''}${S.cell.a==='NÃO'?' · <b>só lojas sem promotor</b>':(S.cell.a==='SIM'?' · <b>só lojas com promotor</b>':'')} <button id="uncell" title="Limpar seleção">✕</button></span>`:'';
  let h=`<h1>Mapa da Mina</h1><p class="sub">Onde estão as lojas, quais têm promotor e onde estão os buracos. Clique num quadrado para ver as lojas dele na tabela.</p>
  <div class="kpis">
    <div class="kpi"><div class="l">Lojas</div><div class="v">${int(K.n)}</div><div class="s">${S.cell?'na seleção':'nos filtros atuais'}</div></div>
    <div class="kpi"><div class="l">Com promotor</div><div class="v">${int(K.at)}</div><div class="s">${pct(K.pa)} das lojas</div></div>
    <div class="kpi"><div class="l">Sem promotor</div><div class="v">${int(K.nao)}</div><div class="s">lojas descobertas</div></div>
    <div class="kpi"><div class="l">Promotores alocados</div><div class="v">${int(K.prom)}</div><div class="s">soma do quadro (QLP)</div></div>
    <div class="kpi"><div class="l">Volume Seara médio</div><div class="v">${int(K.vol)}</div><div class="s">média das lojas com dado</div></div>
  </div>
  <div class="card"><div class="ctrl"><div><span class="cl">Linhas da grade</span><div class="seg" id="segrow">${HM_ROWS.map(([k,l])=>`<button data-v="${k}" class="${S.hm.row===k?'on':''}">${l}</button>`).join('')}</div></div>
   <div><span class="cl">Cor mostra</span><div class="seg" id="segmet">${HM_MET.map(([k,l])=>`<button data-v="${k}" class="${m===k?'on':''}">${l}</button>`).join('')}</div></div></div>
   <p class="mut" style="margin:4px 0 10px">${MET_HELP[m]}</p>
   <div class="heatwrap"><div class="hmscroll">${hg.html}</div>
   <div class="side"><h3 style="margin:0 0 6px">Mapa do Brasil por UF</h3>${tileMap()}
     <div class="lg"><span>${mfmt(hg.mn,m)}</span><i style="background:${rampCss}"></i><span>${mfmt(hg.mx,m)}</span></div></div></div>
   <div class="mut" style="font-size:12px;margin-top:6px">${hg.shown<hg.total?`Mostrando as ${hg.shown} maiores de ${hg.total}. Use os filtros do topo para focar. `:''}Quadrado cinza com “·” = sem lojas.</div></div>
  <div class="toolbar" id="tbl" style="margin-top:16px"><button class="btn" id="xlsx">⬇ Exportar Excel (.xlsx)</button><button class="btn ghost" id="csv">⬇ Exportar CSV</button><span class="badge">${int(rows.length)} lojas na exportação · todas as colunas</span>${chip}</div>
  <div class="tw"><table class="t"><thead><tr>${cols.map(c=>`<th data-k="${c.k}" class="${c.t?'n':''}" title="${esc(c.h||'Clique para ordenar')}">${esc(c.l)}${S.sort.k===c.k?(S.sort.d>0?' ▲':' ▼'):''}</th>`).join('')}</tr></thead><tbody>
  ${sl.map(r=>`<tr>${cols.map(c=>`<td class="${c.t?'n':''}" title="${c.t?'':esc(r[c.k])}">${cell(c,r)}</td>`).join('')}</tr>`).join('')||`<tr><td colspan="${cols.length}" style="padding:20px;text-align:center;color:#6B7280">Nenhuma loja com esses filtros.</td></tr>`}
  </tbody></table></div>
  <div class="pager"><span>Página ${S.page+1} de ${pages}</span><button id="pv" ${S.page?'':'disabled'}>‹ Anterior</button><button id="nx" ${S.page<pages-1?'':'disabled'}>Próxima ›</button></div>`;
  $('#app').innerHTML=h;
  $$('#segrow button').forEach(b=>b.onclick=()=>{S.hm.row=b.dataset.v;S.cell=null;S.page=0;render()});
  $$('#segmet button').forEach(b=>b.onclick=()=>{S.hm.metric=b.dataset.v;render()});
  const cellAt=()=>S.hm.metric==='nao'?'NÃO':((S.hm.metric==='rup'||S.hm.metric==='vol')?'SIM':null);
  $$('td.hc').forEach(td=>td.addEventListener('click',()=>{ if(td.classList.contains('empty'))return; S.cell={f:S.hm.row,v:td.dataset.r,c:td.dataset.c||null,a:cellAt()}; S.page=0; render(); $('#tbl').scrollIntoView({behavior:'smooth',block:'start'}); }));
  $$('.tile[data-uf]').forEach(t=>t.addEventListener('click',()=>{ S.hm.row='uf'; S.cell={f:'uf',v:t.dataset.uf,c:null,a:cellAt()}; S.page=0; render(); $('#tbl').scrollIntoView({behavior:'smooth',block:'start'}); }));
  const un=$('#uncell'); if(un) un.onclick=()=>{S.cell=null;S.page=0;render()};
  $$('th[data-k]').forEach(t=>t.addEventListener('click',()=>{const k=t.dataset.k;S.sort=S.sort.k===k?{k,d:-S.sort.d}:{k,d:-1};S.page=0;render();}));
  $('#pv').onclick=()=>{S.page--;render();$('#tbl').scrollIntoView()}; $('#nx').onclick=()=>{S.page++;render();$('#tbl').scrollIntoView()};
  $('#csv').onclick=()=>exportRows(sortRows(base,S.sort),COLS,'mapa_da_mina','csv');
  $('#xlsx').onclick=()=>exportRows(sortRows(base,S.sort),COLS,'mapa_da_mina','xlsx');
}

/* ----- exportação ----- */
function stamp(){const d=new Date();const p=n=>String(n).padStart(2,'0');return `${d.getFullYear()}${p(d.getMonth()+1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`}
function save(blob,name){
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=name; document.body.appendChild(a); a.click(); setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1500);
  toast(CFG.somenteLocal?'Prévia: o download é bloqueado aqui. Na versão publicada o arquivo baixa normalmente.':'Arquivo gerado: '+name);
}
function exportRows(rows,cols,base,fmt,extra){
  const cs=extra?extra.concat(cols):cols; const name=`${base}_${stamp()}.${fmt}`;
  if(!rows.length){toast('Nada para exportar com os filtros atuais.');return;}
  const val=(c,r)=>c.fn?c.fn(r):r[c.k];
  if(fmt==='csv'){
    const q=v=>{ if(v==null)return ''; if(typeof v==='number')return String(v).replace('.',','); v=String(v); return /[";\n\r]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v; };
    const txt='\ufeff'+[cs.map(c=>q(c.l)).join(';')].concat(rows.map(r=>cs.map(c=>q(val(c,r))).join(';'))).join('\r\n');
    save(new Blob([txt],{type:'text/csv;charset=utf-8'}),name); return;
  }
  const go=()=>{
    const aoa=[cs.map(c=>c.l)].concat(rows.map(r=>cs.map(c=>{const v=val(c,r);return v==null?null:v;})));
    const ws=XLSX.utils.aoa_to_sheet(aoa);
    cs.forEach((c,ci)=>{ if(c.t==='pct'){ for(let ri=1;ri<aoa.length;ri++){const a=XLSX.utils.encode_cell({r:ri,c:ci}); if(ws[a]) ws[a].z='0%';} } });
    ws['!cols']=cs.map(c=>({wch:Math.min(40,Math.max(10,c.l.length+2))})); ws['!autofilter']={ref:ws['!ref']};
    const wb=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb,ws,'Base');
    const out=XLSX.write(wb,{bookType:'xlsx',type:'array'});
    save(new Blob([out],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),name);
  };
  if(window.XLSX) return go();
  toast('Gerando Excel…');
  const s=document.createElement('script'); s.src='https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
  s.onload=go; s.onerror=()=>toast('Não consegui carregar o gerador de Excel. Use a exportação em CSV.'); document.head.appendChild(s);
}

/* ----- Plano de Realocação ----- */
const MOTIVOS=['Férias / afastamento','Decisão do supervisor ou coordenador','Conhecimento local da loja','Loja em reforma ou fechada','Outro'];
const regOf=r=>r.regional||'(sem regional)';
const du=r=>Math.max(1,Math.round(r.qlp_medio||0));
function savePlano(){ try{ localStorage.setItem('lojas_alvo_plano_v1',JSON.stringify({manual:S.manual,block:S.block})); }catch(e){} }
function loadPlano(){ try{ const j=JSON.parse(localStorage.getItem('lojas_alvo_plano_v1')||'{}'); S.manual=j.manual||[]; S.block=j.block||{o:{},d:{}}; }catch(e){ S.manual=[]; S.block={o:{},d:{}}; } if(!S.block.o)S.block.o={}; if(!S.block.d)S.block.d={}; }
function plan(){
  const mOs=new Set(S.manual.map(m=>m.o)), mDs=new Set(S.manual.map(m=>m.d));
  const regs=Array.from(new Set(S.rows.map(regOf))).sort((a,b)=>a.localeCompare(b,'pt-BR'));
  const P={regs,reg:{},moves:[],don:[],rec:[]};
  regs.forEach(g=>{
    const corte=+S.meta[g]||0;
    const man=S.manual.filter(m=>m.reg===g);
    const libMan=man.reduce((a,m)=>a+(+m.qty||0),0);
    const remain=Math.max(0,corte-libMan);
    const pool=S.rows.filter(r=>regOf(r)===g&&r.atendimento==='SIM'&&(r.qlp_medio||0)>0&&(r.score_doadora||0)>0&&!mOs.has(r._k)&&!S.block.o[r._k])
      .sort((a,b)=>(b.score_doadora-a.score_doadora)||(b.qlp_medio-a.qlp_medio)||((a.volume||0)-(b.volume||0)));
    let cum=0; const units=[];
    pool.forEach((r,i)=>{ const u=du(r), before=cum; cum+=u; const sel=remain>0&&before<remain; if(sel){ for(let k=0;k<u;k++) units.push(r); } P.don.push({r,rank:i+1,u,cum,sel,g}); });
    const recs=S.rows.filter(r=>regOf(r)===g&&r.atendimento==='NÃO'&&r.loja_alvo!=='NÃO ALVO'&&(r.score_receptora||0)>0&&!mDs.has(r._k)&&!S.block.d[r._k])
      .sort((a,b)=>(b.score_receptora-a.score_receptora)||((b.volume||0)-(a.volume||0)));
    recs.forEach((r,i)=>P.rec.push({r,rank:i+1,g}));
    const manMoves=man.map(m=>({id:m.id,reg:g,tipo:'Manual',o:S.byKey[m.o],d:S.byKey[m.d],qty:+m.qty||0,motivo:m.motivo||'',obs:m.obs||''})).filter(m=>m.o&&m.d);
    const left=units.slice(), sug=[];
    for(const rc of recs){
      if(!left.length) break; let bi=0,bs=-1;
      left.forEach((dn,i)=>{ const s=(dn.cidade&&dn.cidade===rc.cidade?2:0)+(dn.uf===rc.uf?1:0); if(s>bs){bs=s;bi=i;} });
      const dn=left.splice(bi,1)[0]; sug.push({reg:g,tipo:'Sugestão',o:dn,d:rc,qty:1,motivo:'',obs:''});
    }
    P.moves.push(...manMoves,...sug);
    P.reg[g]={corte,libMan,libSug:sug.length,tot:libMan+sug.length,sem:left.length,nRec:recs.length};
  });
  return P;
}
function modal(html,mount){ const m=document.createElement('div'); m.className='modal'; m.innerHTML=`<div class="mbox">${html}</div>`; m.addEventListener('click',e=>{ if(e.target===m) m.remove(); }); document.body.appendChild(m); if(mount) mount(m); return m; }
function pickStore(opt,cb){
  const pool=S.rows.filter(r=>regOf(r)===opt.reg&&(opt.mode==='o'?r.atendimento==='SIM':true));
  modal(`<h3 style="margin:0 0 8px">${opt.title}</h3><p class="mut" style="margin:0 0 8px">Regional ${esc(opt.reg)}. Busque por nome, cidade, CNPJ ou código.</p><input type="search" class="search" id="pk" style="width:100%" placeholder="Buscar loja…"><div class="pkl" id="pkl"></div><div style="text-align:right;margin-top:8px"><button class="btn ghost" id="pkx">Cancelar</button></div>`,m=>{
    const inp=$('#pk',m), box=$('#pkl',m);
    const draw=()=>{ const q=inp.value.trim().toLowerCase();
      const list=pool.filter(r=>!q||r._s.includes(q)).sort((a,b)=>opt.mode==='o'?(b.score_doadora-a.score_doadora):(b.score_receptora-a.score_receptora)).slice(0,40);
      box.innerHTML=list.map((r,i)=>`<div class="pki" data-i="${i}"><b>${esc(r.nome_cliente)}</b><small>${esc(r.cidade)}/${esc(r.uf)} · ${esc(nomeCluster(r.loja_alvo))} · ${esc(r.acao||'')} · ${r.atendimento==='SIM'?'promotores '+d1(r.qlp_medio):'sem promotor'} · score ${d1(opt.mode==='o'?r.score_doadora:r.score_receptora)}</small></div>`).join('')||'<div class="mut" style="padding:10px">Nenhuma loja encontrada.</div>';
      $$('.pki',box).forEach(el=>el.onclick=()=>{ const r=list[+el.dataset.i]; m.remove(); cb(r); }); };
    inp.addEventListener('input',draw); $('#pkx',m).onclick=()=>m.remove(); draw(); inp.focus();
  });
}
function askMotivo(titulo,cb){
  modal(`<h3 style="margin:0 0 8px">${titulo}</h3><label class="cl">Motivo</label><select id="mt" class="sel">${MOTIVOS.map(x=>`<option>${x}</option>`).join('')}</select><label class="cl" style="margin-top:8px">Observação (opcional)</label><input id="ob" class="search" style="width:100%" placeholder="Ex.: promotora de férias até 20/01"><div style="text-align:right;margin-top:10px"><button class="btn ghost" id="mx">Cancelar</button> <button class="btn" id="mo">Confirmar</button></div>`,m=>{
    $('#mx',m).onclick=()=>m.remove(); $('#mo',m).onclick=()=>{ const mt=$('#mt',m).value, ob=$('#ob',m).value; m.remove(); cb(mt,ob); };
  });
}

function avaliar(m){
  const o=m.o,d=m.d,P=[],N=[]; let sc=0,hard=false; const add=(ok,t,w)=>{ (ok?P:N).push(t); sc+=ok?w:-w; };
  const acaoO=o.acao||'', acaoD=d.acao||'';
  // origem
  if(/PROTEGER/.test(acaoO)){ add(false,`Sai de loja a <b>proteger</b> (${esc(acaoO.toLowerCase())}): tirar o promotor põe a venda em risco`,3); hard=true; }
  if(o.loja_alvo==='NÃO ALVO') add(true,'A loja de origem está <b>fora da lista alvo</b>, então é menos prioritária',2);
  else if(acaoO==='REVISAR ALOCAÇÃO') add(true,'A origem está marcada <b>Revisar alocação</b> (promotor em loja de baixa prioridade)',2);
  else if(/EVOLUIR|CONQUISTAR/.test(acaoO)) add(false,`A origem é loja alvo em desenvolvimento (${esc(acaoO.toLowerCase())}): tirar o promotor trava a evolução`,1);
  if(o.volume!=null && o.volume<5000) add(true,`Volume baixo na origem (${int(o.volume)})`,1);
  else if(o.volume!=null && o.volume>17000) add(false,`Volume alto na origem (${int(o.volume)}): loja relevante para a Seara`,1);
  if(o.produtividade!=null && o.produtividade<0.63) add(true,`Produtividade baixa na origem (${pct(o.produtividade)})`,1);
  if((o.score_doadora||0)>=33) add(true,`Score de doadora alto (${d1(o.score_doadora)})`,1);
  else if((o.score_doadora||0)<=0) add(false,`Score de doadora baixo (${d1(o.score_doadora||0)}): o sistema não indicaria essa loja para ceder`,2);
  // destino
  if(d.loja_alvo==='NÃO ALVO'){ add(false,'O destino está <b>fora da lista alvo</b>: não é prioridade de cobertura',3); hard=true; }
  else if(acaoD==='PRIORIZAR ATENDIMENTO') add(true,'O destino é <b>alvo prioritário sem promotor</b> (Priorizar atendimento)',3);
  else if(acaoD==='REVISAR NÃO ALOCAÇÃO') add(false,'O destino está marcado <b>Revisar não alocação</b>: baixa prioridade para receber',2);
  if(d.atendimento==='SIM') add(false,'O destino <b>já tem promotor</b>',2);
  if(/^HIGH/.test(d.loja_alvo||'')) add(true,'Loja grande para o mercado: mais venda em jogo',1);
  if((d.score_receptora||0)>=35) add(true,`Score de receptora alto (${d1(d.score_receptora)})`,1);
  else if((d.score_receptora||0)<=0) add(false,`Score de receptora baixo (${d1(d.score_receptora||0)})`,2);
  // deslocamento
  if(o.regional!==d.regional){ add(false,'Origem e destino estão em <b>regionais diferentes</b>',2); }
  else if(o.cidade&&o.cidade===d.cidade) add(true,'Mesma cidade: deslocamento curto',1);
  else if(o.uf===d.uf) P.push('Mesmo estado');
  else add(false,'Outro estado: deslocamento longo',1);
  if(m.qty>(o.qlp_medio||0)+0.01) add(false,`Move ${d1(m.qty)} promotor(es), mas a origem tem ${d1(o.qlp_medio)} (o restante sai de outra loja que ele cobre)`,1);
  const nivel=hard||sc<0?'bad':(sc>=4?'ok':'mid');
  const tit=nivel==='ok'?'Boa movimentação':(nivel==='mid'?'Aceitável':'Não recomendada');
  return {nivel,tit,P,N,sc,txt:[].concat(P.map(x=>'+ '+x),N.map(x=>'− '+x)).map(x=>x.replace(/<[^>]+>/g,'')).join(' | ')};
}
const sameTxt=(a,b)=>a.cidade&&a.cidade===b.cidade?'📍 mesma cidade':(a.uf===b.uf?'mesmo estado':'outro estado');
const storeCell=(r,extra)=>`<b title="${esc(r.nome_cliente)}">${esc(r.nome_cliente)}</b><small>${esc(r.cidade)}/${esc(r.uf)} · ${esc(nomeCluster(r.loja_alvo))} · ${esc(r.acao||'')}${extra?' · '+extra:''}</small>`;
function viewReal(){
  const P=plan(), regs=P.regs;
  let tc=0,tm=0,ts=0,tt=0,tsem=0,tr=0;
  const lines=regs.map(g=>{ const x=P.reg[g]; tc+=x.corte;tm+=x.libMan;ts+=x.libSug;tt+=x.tot;tsem+=x.sem;tr+=x.nRec;
    const cov=x.corte>0?x.tot/x.corte:null;
    return `<tr><td>${esc(g)}</td><td class="n"><input class="num" type="number" min="0" step="1" data-reg="${esc(g)}" value="${x.corte||0}"></td><td class="n">${int(x.libMan)}</td><td class="n">${int(x.libSug)}</td><td class="n"><b>${int(x.tot)}</b></td><td class="n">${cov==null?'–':pct(cov)}</td><td class="n">${int(x.sem)}</td><td class="n">${int(x.nRec)}</td></tr>`; }).join('');
  const T=S.plan.tab, R=S.plan.reg;
  const moves=P.moves.filter(m=>!R||m.reg===R);
  let tabHtml='';
  if(T==='mov'){
    tabHtml=`<div class="tw"><table class="t mv"><thead><tr><th class="n">#</th><th>Regional</th><th>SAI DE (doadora)</th><th></th><th>VAI PARA (receptora)</th><th class="n">Prom.</th><th>Origem</th><th>Por que mover? (avaliação)</th><th>Ajustar</th></tr></thead><tbody>
    ${moves.map((m,i)=>`<tr class="${m.tipo==='Manual'?'man':''}"><td class="n">${i+1}</td><td>${esc(m.reg)}</td><td class="from">${storeCell(m.o,'tinha '+d1(m.o.qlp_medio)+' prom.')}</td><td class="arr">➜</td><td class="to">${storeCell(m.d,sameTxt(m.o,m.d))}</td><td class="n"><b>${d1(m.qty)}</b></td><td><span class="pill ${m.tipo==='Manual'?'man':'sug'}">${m.tipo}</span></td><td class="why">${(()=>{const v=avaliar(m);return `<span class="vd ${v.nivel}">${v.nivel==='ok'?'✔':(v.nivel==='mid'?'●':'⚠')} ${v.tit}</span><ul>${v.P.map(x=>`<li class="p">${x}</li>`).join('')}${v.N.map(x=>`<li class="n">${x}</li>`).join('')}</ul>`})()}${m.motivo?`<small><b>Seu motivo:</b> ${esc(m.motivo)}${m.obs?' — '+esc(m.obs):''}</small>`:''}</td>
      <td class="acts">${m.tipo==='Manual'?`<button class="mini" data-a="rm" data-id="${m.id}" title="Remover este movimento manual">Remover</button>`:
        `<button class="mini" data-a="td" data-o="${esc(m.o._k)}" data-d="${esc(m.d._k)}" data-r="${esc(m.reg)}" title="Escolher outra loja para receber">Trocar destino</button><button class="mini" data-a="to" data-o="${esc(m.o._k)}" data-d="${esc(m.d._k)}" data-r="${esc(m.reg)}" title="Escolher outra loja para ceder">Trocar origem</button><button class="mini bad" data-a="bo" data-o="${esc(m.o._k)}" title="Não tirar promotor desta loja (ex.: férias)">Não tirar daqui</button><button class="mini bad" data-a="bd" data-d="${esc(m.d._k)}" title="Não levar promotor para esta loja">Não levar pra cá</button>`}</td></tr>`).join('')||'<tr><td colspan="9" style="padding:20px;text-align:center;color:#6B7280">Digite uma meta de corte acima para o sistema sugerir os movimentos, ou adicione um movimento manual.</td></tr>'}
    </tbody></table></div><div class="pager"><span>${int(moves.length)} movimentos</span></div>`;
  } else {
    const list=T==='doadoras'?P.don.filter(x=>!R||x.g===R):P.rec.filter(x=>!R||x.g===R);
    const shown=list.slice(0,300), sc=T==='doadoras'?'score_doadora':'score_receptora';
    tabHtml=`<p class="mut" style="margin:0 0 8px">${T==='doadoras'?'Lojas com promotor ordenadas das que mais podem ceder para as que menos podem. As marcadas em verde estão dentro da meta e entram na sugestão.':'Lojas alvo sem promotor ordenadas das que mais merecem receber.'}</p>
    <div class="tw"><table class="t"><thead><tr><th class="n">#</th><th>Regional</th><th>Rede</th><th>Loja</th><th>Cidade</th><th>UF</th><th>Cluster</th><th>Ação</th><th class="n">QLP médio</th><th class="n">Produtiv.</th><th class="n">Volume</th><th class="n">Ruptura</th><th class="n">Score</th>${T==='doadoras'?'<th class="n">Pode ceder</th><th class="n">Acumulado</th><th>Meta</th>':''}</tr></thead><tbody>
    ${shown.map(x=>{const r=x.r; return `<tr class="${x.sel?'sel':''}"><td class="n">${x.rank}</td><td>${esc(r.regional)}</td><td>${esc(r.rede)}</td><td title="${esc(r.nome_cliente)}">${esc(r.nome_cliente)}</td><td>${esc(r.cidade)}</td><td>${esc(r.uf)}</td><td>${esc(nomeCluster(r.loja_alvo))}</td><td>${esc(r.acao)}</td><td class="n">${d1(r.qlp_medio)}</td><td class="n">${pct(r.produtividade)}</td><td class="n">${int(r.volume)}</td><td class="n">${pct(r.ruptura)}</td><td class="n"><b>${d1(r[sc])}</b></td>${T==='doadoras'?`<td class="n">${int(x.u)}</td><td class="n">${int(x.cum)}</td><td>${x.sel?'✔ dentro da meta':''}</td>`:''}</tr>`}).join('')||'<tr><td colspan="16" style="padding:20px;text-align:center;color:#6B7280">Nenhuma loja.</td></tr>'}
    </tbody></table></div><div class="pager"><span>Mostrando ${int(shown.length)} de ${int(list.length)} (a exportação leva todas)</span></div>`;
  }
  const bo=Object.entries(S.block.o), bd=Object.entries(S.block.d);
  const dr=S.draft||(S.draft={reg:R||regs[0],o:null,d:null,qty:1,motivo:MOTIVOS[0],obs:''});
  let h=`<h1>Plano de Realocação</h1><p class="sub">De quais lojas tirar promotor e para quais levar, com a sugestão do sistema e o seu ajuste manual.</p>
  ${helpBox('real','Como usar esta tela (5 passos)',`<ol><li><b>Digite a meta de corte</b> de cada regional (quantos promotores precisam sair). Ela fica salva.</li>
   <li>A tabela <b>Plano de movimentos</b> mostra a <b>sugestão</b>: de qual loja sai o promotor e para qual loja ele vai. O sistema escolhe as doadoras com maior score e leva para as receptoras com maior score, preferindo a mesma cidade e o mesmo estado.</li>
   <li>A coluna <b>Por que mover?</b> explica a razão de cada movimento e dá um veredito: <b>Boa</b>, <b>Aceitável</b> ou <b>Não recomendada</b>. Isso vale também para os movimentos que você fizer à mão.</li>
   <li><b>Ajuste do seu jeito:</b> troque a origem ou o destino, marque “Não tirar daqui” (ex.: promotora de férias) ou “Não levar pra cá”, ou <b>adicione um movimento manual</b>. O sistema refaz a sugestão sem as lojas que você bloqueou.</li>
   <li><b>Exporte</b> o plano final em Excel ou CSV para enviar ao supervisor ou coordenador.</li></ol>
   <p class="mut">Os ajustes manuais e bloqueios ficam salvos <b>só neste navegador</b>; para compartilhar, exporte o plano. Os filtros do topo não afetam este plano.</p>`)}
  <div class="card"><h3 style="margin-top:0">Meta de corte por regional <span class="badge ${S.metaOnline?'ok':'warn'}">${S.metaOnline?'meta salva no banco · todos veem':'meta salva só neste navegador'}</span></h3>
  <div class="tw" style="max-height:none"><table class="t"><thead><tr><th>Regional</th><th class="n">Corte solicitado (promotores)</th><th class="n">Definido manualmente</th><th class="n">Sugestão do sistema</th><th class="n">Total do plano</th><th class="n">Cobertura da meta</th><th class="n">Sem destino</th><th class="n">Receptoras disponíveis</th></tr></thead><tbody>${lines}
  <tr style="font-weight:700"><td>Total</td><td class="n">${int(tc)}</td><td class="n">${int(tm)}</td><td class="n">${int(ts)}</td><td class="n">${int(tt)}</td><td class="n">${tc>0?pct(tt/tc):'–'}</td><td class="n">${int(tsem)}</td><td class="n">${int(tr)}</td></tr></tbody></table></div>
  <p class="mut" style="font-size:12px;margin:8px 0 0">Doadora elegível = loja com promotor (QLP médio &gt; 0) e score de doadora &gt; 0. Cada promotor movido conta 1. “Sem destino” = promotores liberados para os quais não havia receptora disponível.</p></div>
  <details class="card" id="mform" style="margin-top:14px" ${S.formOpen?'open':''}><summary style="cursor:pointer;font-weight:700;color:var(--red-d)">➕ Adicionar movimento manual (caso que o sistema não mapeou)</summary>
   <div class="ctrl" style="margin-top:10px;align-items:flex-end">
    <div><span class="cl">Regional</span><select id="dreg" class="sel">${regs.map(g=>`<option ${g===dr.reg?'selected':''}>${esc(g)}</option>`).join('')}</select></div>
    <div><span class="cl">Sai de</span><button class="btn ghost" id="dpo">${dr.o?esc(dr.o.nome_cliente.slice(0,46)):'Escolher loja…'}</button></div>
    <div><span class="cl">Vai para</span><button class="btn ghost" id="dpd">${dr.d?esc(dr.d.nome_cliente.slice(0,46)):'Escolher loja…'}</button></div>
    <div><span class="cl">Promotores</span><input id="dq" class="num" type="number" min="0.5" step="0.5" value="${dr.qty}"></div>
    <div><span class="cl">Motivo</span><select id="dmt" class="sel">${MOTIVOS.map(x=>`<option ${x===dr.motivo?'selected':''}>${x}</option>`).join('')}</select></div>
    <div style="flex:1;min-width:200px"><span class="cl">Observação</span><input id="dob" class="search" style="width:100%" value="${esc(dr.obs)}" placeholder="Opcional"></div>
    <div><button class="btn" id="dadd">Adicionar ao plano</button></div></div><div id="dprev" style="margin-top:10px"></div></details>
  ${(bo.length||bd.length)?`<div class="card" style="margin-top:14px"><h3 style="margin-top:0">Lojas bloqueadas por você</h3><div class="blk">${bo.map(([k,v])=>S.byKey[k]?`<span class="chip">🚫 não tirar: <b>${esc(S.byKey[k].nome_cliente.slice(0,40))}</b> · ${esc(v.motivo)} <button data-a="ub" data-t="o" data-k="${esc(k)}">✕</button></span>`:'').join('')}${bd.map(([k,v])=>S.byKey[k]?`<span class="chip">🚫 não levar: <b>${esc(S.byKey[k].nome_cliente.slice(0,40))}</b> · ${esc(v.motivo)} <button data-a="ub" data-t="d" data-k="${esc(k)}">✕</button></span>`:'').join('')}</div></div>`:''}
  <div class="tabs2" style="margin-top:14px"><button data-t="mov" class="${T==='mov'?'on':''}">Plano de movimentos</button><button data-t="doadoras" class="${T==='doadoras'?'on':''}">Doadoras (ranking)</button><button data-t="receptoras" class="${T==='receptoras'?'on':''}">Receptoras (ranking)</button>
  <select id="preg" class="sel" style="margin-left:8px"><option value="">Todas as regionais</option>${regs.map(g=>`<option ${g===R?'selected':''}>${esc(g)}</option>`).join('')}</select>
  <button class="btn ghost" id="pxl" style="margin-left:auto">⬇ Exportar plano (Excel)</button><button class="btn ghost" id="pcsv">⬇ CSV</button></div>${tabHtml}`;
  $('#app').innerHTML=h;
  $$('.tabs2 button[data-t]').forEach(b=>b.onclick=()=>{S.plan.tab=b.dataset.t;render()});
  $('#preg').onchange=e=>{S.plan.reg=e.target.value;render()};
  let tm2; $$('input.num[data-reg]').forEach(i=>{ i.addEventListener('input',()=>{ clearTimeout(tm2); tm2=setTimeout(async()=>{ await saveMeta(i.dataset.reg,Math.max(0,+i.value||0)); render(); },700); }); });
  // formulário manual
  const det=$('#mform'); det.addEventListener('toggle',()=>{S.formOpen=det.open});
  $('#dreg').onchange=e=>{dr.reg=e.target.value;dr.o=null;dr.d=null;S.formOpen=true;render()};
  const keep=()=>{ dr.qty=+$('#dq').value||1; dr.motivo=$('#dmt').value; dr.obs=$('#dob').value; };
  const prev=()=>{ const el=$('#dprev'); if(!el) return; if(!dr.o||!dr.d){ el.innerHTML='<span class="mut" style="font-size:12.5px">Escolha a origem e o destino para ver se a movimentação é boa e por quê.</span>'; return; }
    const v=avaliar({o:dr.o,d:dr.d,qty:+$('#dq').value||1}); el.innerHTML=`<span class="vd ${v.nivel}">${v.nivel==='ok'?'✔':(v.nivel==='mid'?'●':'⚠')} ${v.tit}</span><div class="why"><ul style="list-style:none;padding:0;margin:6px 0 0">${v.P.map(x=>`<li class="p">${x}</li>`).join('')}${v.N.map(x=>`<li class="n">${x}</li>`).join('')}</ul></div>`; };
  $('#dq').addEventListener('input',prev); prev();
  $('#dpo').onclick=()=>{ keep(); pickStore({reg:dr.reg,mode:'o',title:'Escolher a loja de onde SAI o promotor'},r=>{dr.o=r;S.formOpen=true;render()}); };
  $('#dpd').onclick=()=>{ keep(); pickStore({reg:dr.reg,mode:'d',title:'Escolher a loja para onde VAI o promotor'},r=>{dr.d=r;S.formOpen=true;render()}); };
  $('#dadd').onclick=()=>{ keep(); if(!dr.o||!dr.d){ toast('Escolha a loja de origem e a de destino.'); return; } if(dr.o._k===dr.d._k){ toast('Origem e destino são a mesma loja.'); return; }
    S.manual.push({id:'m'+Date.now(),reg:dr.reg,o:dr.o._k,d:dr.d._k,qty:dr.qty,motivo:dr.motivo,obs:dr.obs}); savePlano(); S.draft=null; S.formOpen=false; toast('Movimento manual adicionado ao plano.'); render(); };
  // ações da tabela
  $$('#app [data-a]').forEach(b=>b.addEventListener('click',()=>{
    const a=b.dataset.a, reg=b.dataset.r;
    if(a==='rm'){ S.manual=S.manual.filter(m=>m.id!==b.dataset.id); savePlano(); render(); }
    else if(a==='ub'){ delete S.block[b.dataset.t][b.dataset.k]; savePlano(); render(); }
    else if(a==='bo'){ askMotivo('Não tirar promotor desta loja',(mt,ob)=>{ S.block.o[b.dataset.o]={motivo:mt+(ob?' — '+ob:'')}; savePlano(); render(); }); }
    else if(a==='bd'){ askMotivo('Não levar promotor para esta loja',(mt,ob)=>{ S.block.d[b.dataset.d]={motivo:mt+(ob?' — '+ob:'')}; savePlano(); render(); }); }
    else if(a==='td'){ pickStore({reg,mode:'d',title:'Trocar o destino: escolha a loja que vai receber'},r=>askMotivo('Motivo da troca de destino',(mt,ob)=>{ S.manual.push({id:'m'+Date.now(),reg,o:b.dataset.o,d:r._k,qty:1,motivo:mt,obs:ob}); savePlano(); render(); })); }
    else if(a==='to'){ pickStore({reg,mode:'o',title:'Trocar a origem: escolha a loja que vai ceder'},r=>askMotivo('Motivo da troca de origem',(mt,ob)=>{ S.manual.push({id:'m'+Date.now(),reg,o:r._k,d:b.dataset.d,qty:1,motivo:mt,obs:ob}); savePlano(); render(); })); }
  }));
  // exportação
  const sd=(side,l,f)=>({l:`${side} · ${l}`,fn:m=>f(m[side==='SAI DE'?'o':'d'])});
  const mk=side=>[sd(side,'Loja',r=>r.nome_cliente),sd(side,'Rede',r=>r.rede),sd(side,'Cidade',r=>r.cidade),sd(side,'UF',r=>r.uf),sd(side,'CNPJ',r=>r.cnpj),sd(side,'Cód. loja',r=>r.cod_loja),sd(side,'Cluster',r=>nomeCluster(r.loja_alvo)),sd(side,'Ação',r=>r.acao),sd(side,'QLP médio',r=>r.qlp_medio),sd(side,'Score',r=>side==='SAI DE'?r.score_doadora:r.score_receptora)];
  const pc=[{l:'Regional',fn:m=>m.reg},{l:'Origem do movimento',fn:m=>m.tipo}].concat(mk('SAI DE'),mk('VAI PARA'),[{l:'Promotores',fn:m=>m.qty},{l:'Avaliação',fn:m=>avaliar(m).tit},{l:'Por quê',fn:m=>avaliar(m).txt},{l:'Motivo informado',fn:m=>m.motivo},{l:'Observação',fn:m=>m.obs},{l:'Mesma cidade/estado?',fn:m=>sameTxt(m.o,m.d).replace('📍 ','')}]);
  const out=T==='mov'?moves:null;
  const doExp=f=>{
    if(T==='mov') return exportRows(moves,pc,'plano_realocacao',f);
    const list=(T==='doadoras'?P.don:P.rec).filter(x=>!R||x.g===R); const sc=T==='doadoras'?'score_doadora':'score_receptora';
    const cs=COLS.filter(c=>['regional','rede','nome_cliente','endereco','bairro','cidade','uf','cnpj','cod_loja','qlp_medio','atendimento','loja_alvo','acao','produtividade','volume','loja_mais','agp','ruptura','qtd_ponto_extra',sc].includes(c.k));
    exportRows(list.map(x=>Object.assign({},x.r,{_rank:x.rank})),cs,'ranking_'+T,f,[{k:'_rank',l:'Posição'}]);
  };
  $('#pxl').onclick=()=>doExp('xlsx'); $('#pcsv').onclick=()=>doExp('csv');
}

/* ----- Como funciona ----- */
function viewRegras(){
  $('#app').innerHTML=`<div class="doc"><h1>Como Funciona</h1><p class="sub">Comece por aqui se você está chegando agora. ${esc(CFG.baseRotulo)}.</p>

  <h2>Em 1 minuto</h2>
  <div class="note"><b>A ideia:</b> a Nielsen entregou uma lista de lojas e as classificou por <b>quanto a loja importa para o mercado</b> e por <b>quanto a Seara tem de share nela</b>. Sobre essa lista juntamos os dados da Seara (promotor, volume, ruptura, notas) para decidir <b>onde colocar, manter ou tirar promotor</b>.<br><br>
  <b>Números de partida:</b> 6.887 lojas alvo (lista Nielsen) + 1.652 lojas fora da lista alvo = 8.539 lojas na base.</div>
  <table><tr><th>Tela</th><th>Pergunta que ela responde</th></tr>
  <tr><td><b>RAIO X</b></td><td>Onde estão as lojas importantes e quantas já têm promotor?</td></tr>
  <tr><td><b>Scorecard Executivo</b></td><td>Como cada grupo de lojas está em cobertura, volume e execução? (visão para apresentar)</td></tr>
  <tr><td><b>Mapa da Mina</b></td><td>Em quais regionais, estados e redes estão os “buracos” de cobertura? Quais lojas são essas? (com grade de calor, mapa do Brasil e exportação)</td></tr>
  <tr><td><b>Plano de Realocação</b></td><td>De quais lojas tirar promotor e para quais levar, dada a meta de corte de cada regional?</td></tr></table>

  <h2>Quem mede o quê</h2>
  <p>Cada número do sistema vem de um de dois lugares. Nas telas aparece a etiqueta ${WHO_M} ou ${WHO_S}.</p>
  <table><tr><th>Etiqueta</th><th>Informação</th></tr>
  <tr><td>${WHO_M}</td><td><b>Tamanho da loja para o mercado</b> (quanto a loja vende no total) e <b>share da Seara</b> na loja. Vêm do estudo da Nielsen e formam o cluster.</td></tr>
  <tr><td>${WHO_S}</td><td><b>Promotor, volume, ruptura, notas de auditoria e Loja +, pontos extras e produtividade.</b> São dados da Seara, medidos nas lojas que ela atende. Por isso quase todos só existem para lojas com promotor.</td></tr></table>

  <h2>Glossário</h2>
  <table><tr><th>Termo</th><th>O que significa</th></tr>
  <tr><td><b>Cluster</b></td><td>Grupo da loja, no formato <code>TAMANHO SHARE</code>. Ex.: <code>HIGH LOW</code> = loja <b>grande</b> para o mercado com Seara <b>fraca</b>. São 9 combinações.</td></tr>
  <tr><td><b>Loja alvo / fora da lista alvo</b></td><td>Alvo = está na lista de prioridade da Nielsen. Fora da lista = a Seara tem a loja na base, mas ela não é prioridade da Nielsen.</td></tr>
  <tr><td><b>Share</b></td><td>Participação da Seara nas vendas da categoria na loja. Forte = share alto (“Benchmark”), fraca = share baixo (“Oportunidade”).</td></tr>
  <tr><td><b>Tem promotor / atendimento</b></td><td>SIM quando a loja é atendida por promotor da Seara.</td></tr>
  <tr><td><b>Promotores alocados (QLP)</b></td><td>Quadro médio de promotores na loja. A soma mostra quantos promotores estão naquele grupo de lojas.</td></tr>
  <tr><td><b>Volume Seara (ago)</b></td><td>Volume da Seara na loja no mês. Na base atual só está preenchido nas lojas com promotor; nas demais fica em branco, o que não quer dizer que o volume seja zero.</td></tr>
  <tr><td><b>Ruptura</b></td><td>Quanto do mix ideal está faltando na gôndola. Quanto menor, melhor.</td></tr>
  <tr><td><b>Nota de auditoria (AGP) e Nota Loja +</b></td><td>Pontos das avaliações de execução da loja. Quanto maior, melhor.</td></tr>
  <tr><td><b>Pontos extras</b></td><td>Quantidade de pontos extras (exposição adicional) na loja.</td></tr>
  <tr><td><b>Produtividade do promotor</b></td><td>Desempenho do promotor na loja em relação à meta (100% = bateu a meta).</td></tr>
  <tr><td><b>Ação</b></td><td>O que fazer com a loja. Explicada na próxima seção.</td></tr></table>

  <h2>1. De onde vêm os dados</h2>
  <p>Uma única base de lojas (uma linha por loja) com cadastro, atendimento de promotor, volume, notas de execução e o cluster. A base fica guardada no banco e é uma <b>foto fixa</b>: para atualizar, é preciso recarregar a base (me chamar de novo). Tudo nas telas é calculado ao vivo a partir dela e respeita os filtros do topo.</p>

  <h2>2. Cluster (tamanho da loja × share da Seara)</h2>
  <p>O cluster vem pronto da lista da Nielsen (os cortes são definidos lá, não aqui). O primeiro termo é o <b>tamanho da loja para o mercado</b> e o segundo é o <b>share da Seara</b>:</p>
  <table><tr><th>Termo</th><th>Tamanho da loja (1º termo)</th><th>Força da Seara (2º termo)</th></tr>
  <tr><td>HIGH</td><td>Loja grande</td><td>Seara forte · Benchmark</td></tr><tr><td>MEDIUM</td><td>Loja média</td><td>Seara intermediária</td></tr><tr><td>LOW</td><td>Loja pequena</td><td>Seara fraca · Oportunidade</td></tr></table>

  <h2>3. A coluna AÇÃO (regra do Leo)</h2>
  <p>A ação diz o que fazer com cada loja. É calculada na ordem abaixo:</p>
  <table><tr><th>Situação da loja</th><th>Condição</th><th>Ação</th></tr>
  <tr><td rowspan="3">Alvo <b>com</b> promotor</td><td>Seara forte</td><td><span class="tag t-PROTEGER">PROTEGER MARKET SHARE</span></td></tr>
  <tr><td>Seara intermediária</td><td><span class="tag t-EVOLUIR">EVOLUIR MARKET SHARE</span></td></tr>
  <tr><td>Seara fraca</td><td><span class="tag t-CONQUISTAR">CONQUISTAR MARKET SHARE</span></td></tr>
  <tr><td rowspan="2">Alvo <b>sem</b> promotor</td><td>Cluster HIGH HIGH, HIGH MEDIUM, HIGH LOW ou MEDIUM HIGH</td><td><span class="tag t-PRIORIZAR">PRIORIZAR ATENDIMENTO</span></td></tr>
  <tr><td>Demais clusters alvo</td><td><span class="tag t-REVISAR">REVISAR NÃO ALOCAÇÃO</span></td></tr>
  <tr><td rowspan="2">Fora da lista alvo</td><td>Nota de execução ≥ 8</td><td><span class="tag t-PROTEGER">PROTEGER ALOCAÇÃO</span></td></tr>
  <tr><td>Nota de execução &lt; 8</td><td><span class="tag t-REVISAR">REVISAR ALOCAÇÃO</span></td></tr></table>
  <p>O que cada ação pede:</p>
  <table>${Object.keys(ACAO_HELP).map(k=>`<tr><td><span class="tag ${tagCls(k)}">${k}</span></td><td>${ACAO_HELP[k]}</td></tr>`).join('')}</table>

  <h3>Nota de execução (0 a 10) — usada só para loja fora da lista alvo</h3>
  <p><code>Execução = 60% × Produtividade + 20% × Nota da loja + 20% × Ruptura</code></p>
  <table><tr><th>Componente</th><th>Como vira nota</th></tr>
  <tr><td>Produtividade (60%)</td><td>&lt;50% = 0 · 50–59% = 1 · 60–79% = 3 · 80–99% = 7 · ≥100% = 10 (sem produtividade = 0)</td></tr>
  <tr><td>Nota da loja (20%)</td><td>40% × (Loja + ÷ 10) + 60% × (AGP ÷ 10), limitada entre 0 e 10</td></tr>
  <tr><td>Ruptura (20%)</td><td>≤10% = 10 · até 15% = 7 · acima de 15% = 0 (sem dado = 0)</td></tr></table>
  <div class="note">Esta regra foi reconstruída a partir da base original do Leo (a lógica não estava documentada) e bate com 90,7% das ações que estavam gravadas na planilha antiga. Nas faixas em que o Leo não deixou o corte explícito, usamos o corte mais próximo dos dados (nota de execução ≥ 8, o mesmo corte do “PROTEGER”). Por isso o total de “PROTEGER ALOCAÇÃO” (304) e “REVISAR ALOCAÇÃO” (1.348) pode diferir um pouco do que aparece em apresentações antigas (262 e 1.390).</div>

  <h2>4. RAIO X e Scorecard</h2>
  <p>Mostram a mesma matriz 3 × 3: colunas = tamanho da loja para o mercado e linhas = força da Seara, mais o bloco “Fora da lista alvo”. Em cada caixa:</p>
  <ul><li><b>Com / sem promotor:</b> lojas com e sem atendimento.</li>
  <li><b>Promotores alocados:</b> soma do QLP médio das lojas.</li>
  <li><b>Volume médio, ruptura, notas e pontos extras:</b> médias das lojas da caixa (só entram lojas que têm o dado).</li>
  <li><b>% com promotor:</b> lojas com promotor ÷ total de lojas da caixa.</li></ul>
  <p>Ao clicar numa caixa, o Mapa da Mina abre já filtrado naquele cluster.</p>

  <h2>5. Mapa da Mina e exportação</h2>
  <p>A <b>grade de calor</b> (a “batalha naval”) cruza uma dimensão escolhida (regional, UF, rede, coordenador ou supervisor) com os 9 clusters. A cor mostra a métrica que você escolher: nº de lojas, % com promotor, lojas sem promotor, ruptura ou volume. O <b>mapa do Brasil</b> mostra a mesma métrica por UF. Clicar num quadrado filtra a tabela embaixo.</p>
  <p>Os botões de exportar baixam <b>exatamente o que está na tela</b>, com todas as colunas (inclusive endereço, bairro e scores), em Excel ou CSV (separador “;” e vírgula decimal, para abrir direto no Excel em português).</p>

  <h2>6. Plano de Realocação — scores</h2>
  <p>Cada loja recebe dois scores que organizam a fila de realocação. Quanto maior, mais indicada.</p>
  <h3>Score de receptora (para onde levar promotor)</h3>
  <table><tr><th>Critério</th><th>Pontos</th></tr>
  <tr><td>Loja fora da lista alvo</td><td>score zero (não recebe)</td></tr>
  <tr><td>Sem promotor: cluster de loja grande (HIGH …)</td><td>+48</td></tr>
  <tr><td>Sem promotor: demais clusters alvo</td><td>+35</td></tr>
  <tr><td>Ação PRIORIZAR ATENDIMENTO / CONQUISTAR / EVOLUIR / PROTEGER MARKET SHARE</td><td>+20 / +15 / +12 / +8</td></tr>
  <tr><td>Volume ≥ 10 mil</td><td>até +15 (cresce linearmente até 40 mil)</td></tr>
  <tr><td>Ruptura acima de 23%</td><td>+6</td></tr>
  <tr><td>Produtividade acima de 70%</td><td>+3</td></tr></table>
  <h3>Score de doadora (de onde tirar promotor)</h3>
  <table><tr><th>Critério</th><th>Pontos</th></tr>
  <tr><td>Loja com promotor</td><td>+12</td></tr>
  <tr><td>Loja fora da lista alvo</td><td>+25</td></tr>
  <tr><td>Produtividade entre 0% e 70%</td><td>+28</td></tr>
  <tr><td>Ação REVISAR ALOCAÇÃO</td><td>+24</td></tr>
  <tr><td>Volume abaixo de 10 mil</td><td>+8</td></tr>
  <tr><td>Produtividade ≥ 70% e ruptura &lt; 20% (loja funcionando bem)</td><td>−28</td></tr>
  <tr><td>Ação PROTEGER MARKET SHARE</td><td>−14</td></tr></table>
  <div class="note"><b>Duas aproximações para ficar de olho:</b><br>① O critério “Ação Realocar +18” do motor original não foi aplicado porque a nossa lista de ações não tem o valor “REALOCAR”.<br>② O bônus de volume (até +15) usa uma escala linear estimada entre 10 mil e 40 mil, pois o valor exato do motor original não estava visível.</div>
  <h3>Como a meta de corte usa o score</h3>
  <p>Em cada regional, as doadoras elegíveis são ordenadas do maior para o menor score de doadora e cada uma cede o seu quadro (arredondado, mínimo 1 promotor) até somar a meta de corte digitada. Esses promotores são levados para as receptoras de maior score, preferindo a mesma cidade e depois o mesmo estado. O resultado é a tabela “Plano de movimentos”, com a loja de onde sai e a loja para onde vai.</p><p><b>Ajuste manual:</b> é possível trocar a origem ou o destino de um movimento, bloquear uma loja (“Não tirar daqui” em caso de férias, por exemplo, ou “Não levar pra cá”) e adicionar movimentos manuais com motivo e observação. O sistema refaz a sugestão sem as lojas que você bloqueou ou moveu à mão. Os ajustes ficam salvos só no navegador de quem os fez; para compartilhar, exporte o plano em Excel ou CSV. A meta de corte, ao contrário, fica gravada no banco.</p>
  </div>`;
}


/* ----- Capa ----- */
function viewCapa(){
  const h=new Date().getHours(), sau=h<5?'BOA MADRUGADA':(h<12?'BOM DIA':(h<18?'BOA TARDE':'BOA NOITE'));
  const tot=S.rows.length, alvo=S.rows.filter(r=>r.loja_alvo!=='NÃO ALVO').length, com=S.rows.filter(r=>r.atendimento==='SIM').length, bur=S.rows.filter(r=>r.loja_alvo!=='NÃO ALVO'&&r.atendimento!=='SIM').length;
  const cards=[
    ['raiox','🎯','RAIO X','Como está a cobertura de cada grupo de lojas (tamanho × força da Seara)?'],
    ['scorecard','📊','Scorecard Executivo','Quais grupos têm mais lojas, mais promotor e mais oportunidade?'],
    ['mapa','🗺️','Mapa da Mina','Onde estão os “buracos”? Grade de calor por regional, UF, rede e mais.'],
    ['realocacao','🔁','Plano de Realocação','De qual loja tirar o promotor e para qual levar, com avaliação e ajuste manual.'],
    ['regras','📘','Como Funciona','As regras, o glossário e o que cada número significa.']];
  let cells=''; const rows=6, cols=10; const hits={'1-3':1,'3-6':1,'4-2':1,'2-8':1,'5-5':1};
  for(let r=0;r<rows;r++){ for(let c=0;c<cols;c++){ const k=r+'-'+c, d=((r*7+c*13)%17)/10; cells+=`<i class="${hits[k]?'hit':''}" style="--d:${d}s"></i>`; } }
  const num=(n,l,sub)=>`<div class="ck"><b data-n="${n}">0</b><span>${l}</span><small>${sub}</small></div>`;
  $('#app').innerHTML=`<section class="capa">
   <div class="capa-bg"><i class="blob b1"></i><i class="blob b2"></i><i class="blob b3"></i><div class="dots">${Array.from({length:18},(_,i)=>`<span style="left:${(i*37)%100}%;--s:${6+(i%5)*2}s;--dl:${(i%7)*0.9}s;--z:${4+(i%4)*3}px"></span>`).join('')}</div></div>
   <div class="capa-in">
    <div class="capa-top"><img src="logo-seara.png" alt="Seara"><div><b>Lojas Alvo</b><small>Trade Marketing · Dados &amp; Tecnologia</small></div></div>
    <div class="capa-hero">
     <div class="capa-txt">
      <div class="eyebrow">${sau} · BEM-VINDO AO SISTEMA DE LOJAS ALVO</div>
      <h1>Cada promotor na <span class="gold">loja certa.</span></h1>
      <p>Raio X, scorecard, mapa de calor e plano de realocação das lojas alvo da Seara, em um único acesso. Escolha uma tela e comece.</p>
      <div class="capa-cta"><button class="go" data-go="raiox">Entrar no sistema <span>→</span></button><button class="ghost2" data-go="regras">Como funciona</button></div>
     </div>
     <div class="capa-grid" aria-hidden="true"><div class="gl">${cells}</div><div class="gcap">A1 · J6 · cada quadrado é um grupo de lojas</div></div>
    </div>
    <div class="capa-kpis">${num(tot,'lojas na base','referência agosto')}${num(alvo,'lojas alvo','lista de prioridade Nielsen')}${num(com,'com promotor','atendidas hoje')}${num(bur,'alvos sem promotor','os “buracos” de cobertura')}</div>
    <div class="capa-cards">${cards.map((c,i)=>`<button class="cc" data-go="${c[0]}" style="--i:${i}"><span class="ic">${c[1]}</span><b>${c[2]}</b><small>${c[3]}</small><em>Abrir →</em></button>`).join('')}</div>
    <div class="capa-foot">${esc(CFG.baseRotulo)} · dados da Seara e da Nielsen · uso interno</div>
   </div></section>`;
  $$('[data-go]').forEach(b=>b.onclick=()=>{ location.hash=b.dataset.go; });
  const reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  $$('.ck b').forEach(el=>{ const n=+el.dataset.n; if(reduce){ el.textContent=int(n); return; } const t0=performance.now(), dur=1400;
    const step=t=>{ const k=Math.min(1,(t-t0)/dur), e=1-Math.pow(1-k,3); el.textContent=int(Math.round(n*e)); if(k<1&&document.body.contains(el)) requestAnimationFrame(step); }; requestAnimationFrame(step); });
}
/* ---------- roteador ---------- */
const VIEWS={capa:viewCapa,raiox:viewRaioX,scorecard:viewScorecard,mapa:viewMapa,realocacao:viewReal,regras:viewRegras};
function render(){
  document.body.classList.toggle('is-capa',S.view==='capa');
  $('#filtersBar').style.display=(S.view==='capa'||S.view==='regras'||S.view==='realocacao')?'none':'';
  $$('#tabs button').forEach(b=>b.classList.toggle('on',b.dataset.v===S.view));
  (VIEWS[S.view]||viewCapa)();
  $$('details.help').forEach(d=>d.addEventListener('toggle',()=>{ try{ localStorage.setItem('help_'+d.dataset.id,d.open?'1':'0'); }catch(e){} }));
}
function route(){ const h=(location.hash||'#capa').slice(1); S.view=VIEWS[h]?h:'capa'; render(); window.scrollTo(0,0); }

/* ---------- start ---------- */
(async function(){
  $('#tabs').addEventListener('click',e=>{const b=e.target.closest('button[data-v]'); if(b) location.hash=b.dataset.v;});
  try{
    await Promise.all([loadData(),loadMeta()]); loadPlano();
    buildFilters(); applyFilters();
    $('#baseTag').textContent='Trade Marketing · '+CFG.baseRotulo;
    window.addEventListener('hashchange',route);
    $('#load').classList.add('off'); route();
  }catch(e){
    console.error(e);
    $('#load').innerHTML='<div>Não consegui carregar a base.</div><small style="font-weight:400;color:#6B7280;margin-top:6px">'+esc(e.message||e)+'</small>';
  }
})();
})();
