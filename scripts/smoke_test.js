// Teste de fumaça sem navegador: node scripts/smoke_test.js <pasta-do-app>
const fs=require('fs'),vm=require('vm');const D=process.argv[2]||'.';let falhas=0;const confere=(ok,msg)=>{if(!ok){falhas++;console.log('FALHA:',msg);}};
const mk=()=>new Proxy(function(){},{get:(t,p)=>p==='classList'?{add(){},remove(){},toggle(){},contains:()=>false}:p==='dataset'?{}:p==='style'?{}:p==='value'?'':p===Symbol.toPrimitive?()=>'':p==='files'?[]:mk(),set:()=>true,apply:()=>mk()});
const kpi={innerHTML:''}, homeCompras={innerHTML:'',classList:{add(){},remove(){}}}, prevEl={innerHTML:''}, lista={innerHTML:''}, hist={innerHTML:''}, st={textContent:''}, store={};
const doc={querySelector:s=>s==='#inicio-kpis'?kpi:s==='#inicio-compras'?homeCompras:s==='#compras-previsao'?prevEl:s==='#receitas-lista'?lista:s==='#rec-historico-body'?hist:s==='#rec-ia-status'?st:mk(),querySelectorAll:()=>[],addEventListener(){},createElement:()=>mk(),body:mk(),hidden:false};
const ctx={document:doc,localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=String(v),removeItem(){}},location:{hash:'',protocol:'https:',hostname:'x',origin:'x',pathname:'/'},
 navigator:{},console,setInterval(){},setTimeout,clearTimeout,Date,Math,JSON,Promise,URL,Blob:function(){},FileReader:function(){},Image:function(){},history:{replaceState(){}}};
ctx.window=ctx;ctx.addEventListener=()=>{};ctx.matchMedia=()=>({matches:true});ctx.scrollTo=()=>{};ctx.crypto={randomUUID:()=>'abcdefghijklmnop'};
vm.createContext(ctx);
const order=[...fs.readFileSync(D+'/index.html','utf8').matchAll(/<script src="\.\/(js\/[^"]+)"/g)].map(m=>m[1]);
for(const f of order){try{vm.runInContext(fs.readFileSync(D+'/'+f,'utf8'),ctx,{filename:f});}catch(e){console.log('ERRO ao carregar',f,e.message);process.exit(1)}}
const run=s=>vm.runInContext(s,ctx);
const hoje=run('getHojeStr()');
run(`state.medicamentos=[{id:'m1',nome:'Losartana',dosagem:'50mg'}];state.rotinas=[{id:'r1',medId:'m1',horario:'00:01',frequencia:'diario',dataInicio:'${hoje}'},{id:'r2',medId:'m1',horario:'08:00',frequencia:'horas',intervalo:8,dataInicio:'${hoje}'}];state.historico=[]`);
run('refreshAll()');
confere(run('getMedicamentosDoDia(getHojeStr()).length')===3,'doses de hoje (1 diária + 8/8h das 08:00 = 08:00 e 16:00)');
console.log('KPIs:',kpi.innerHTML.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim());
for(const m of ['rotinas','medicamentos','historico','config','inicio']){run(`irParaModulo('${m}')`);}
console.log('moduloAtual =',run('moduloAtual'),'| salvo =',store.med_modulo_atual_v1);

const hoje2=run('getHojeStr()');
run(`state.medicamentos=[{id:'m1',nome:'Azitromicina (Amanda)'}];state.receitas=[{id:'rc1',data:'${hoje2}',paciente:'Amanda',medico:'Dra. D',crm:'CRM-GO 1',hospital:'Inst',tipo:'Controle especial',itens:[{id:'i1',nome:'Azitromicina',dosagem:'500 mg',quantidade:'3 cp',posologia:'1 cp 1x/dia',dias:3,medId:'m1'}]},{id:'rc2',data:'2020-01-01',paciente:'Zé',itens:[{id:'i2',nome:'X',dias:2}]}]`);
run("irParaModulo('receitas')");
confere((lista.innerHTML.match(/<article/g)||[]).length===2&&(hist.innerHTML.match(/<tr/g)||[]).length===2,'cartões e linhas do histórico de receitas');
console.log('status:',[...lista.innerHTML.matchAll(/rounded-full [^"]*">([^<]+)</g)].map(m=>m[1]).join(' | '));
console.log('vincularMed:',run("vincularMed('Azitromicina 500')"),run("vincularMed('Cerumin')")===''?'(Cerumin sem vínculo, ok)':'ERRO');
confere(run("mergeStates({receitas:[{id:'a',updatedAt:'1'}]},{receitas:[{id:'a',updatedAt:'2'},{id:'b'}]}).receitas.length")===2,'merge de receitas');

// ---- Estoque e compras (data fixa: 10/11/2026 12:00, terça)
const AGORA='new Date(2026,10,10,12,0)';
run(`state.medicamentos=[{id:'m1',nome:'Losartana',dosagem:'50 mg'}];state.rotinas=[{id:'r1',medId:'m1',horario:'08:00',frequencia:'diario',dataInicio:'2026-11-08',qtdPorDose:1}];state.compras=[{id:'c1',data:'2026-11-08',farmacia:'Droga X',itens:[{id:'i1',medId:'m1',qtd:10,valor:25.9}],updatedAt:'1'}];state.ajustesEstoque=[];state.equivalenciasNF=[];state.farmacias=[]`);
let p=run(`previsaoMedicamento(state.medicamentos[0],${AGORA})`);
confere(p.estoque===7,'estoque = 10 - 3 doses = 7 (veio '+p.estoque+')');
confere(p.fimData==='2026-11-17'&&p.diasRestantes===7,'acaba em 17/11, 7 dias (veio '+p.fimData+')');
confere(p.dataCompra==='2026-11-14'&&p.diasParaCompra===4,'compra até 14/11 (3 dias antes)');
confere(run(`grupoCompra(previsaoMedicamento(state.medicamentos[0],${AGORA}),'2026-11-10')`)==='semana','grupo = esta semana (até sábado 14/11)');
confere(run("limitesSemana('2026-11-10').fimProx")==='2026-11-21','próxima semana termina 21/11');
confere(p.ultima&&p.ultima.valor===25.9&&p.ultima.farmacia==='Droga X','último valor e farmácia');
run(`state.ajustesEstoque=[{id:'a1',medId:'m1',data:'2026-11-10',hora:'10:00',qtd:4}]`);
p=run(`previsaoMedicamento(state.medicamentos[0],${AGORA})`);
confere(p.estoque===4&&p.fimData==='2026-11-14','contagem às 10:00 = 4 (dose das 08:00 já estava na contagem)');
run(`state.ajustesEstoque=[];state.rotinas[0].qtdPorDose=0.5`);
p=run(`previsaoMedicamento(state.medicamentos[0],${AGORA})`);
confere(p.estoque===8.5&&p.fimData==='2026-11-27','meio comprimido por dose: 8,5 e acaba em 27/11 (veio '+p.estoque+' / '+p.fimData+')');
run(`state.rotinas[0].qtdPorDose=1;state.rotinas[0].dataFim='2026-11-12'`);
confere(run(`previsaoMedicamento(state.medicamentos[0],${AGORA})`).status==='suficiente','tratamento termina antes do estoque acabar = suficiente');
run(`state.rotinas[0].dataFim=null;state.compras=[]`);
confere(run(`previsaoMedicamento(state.medicamentos[0],${AGORA})`).status==='sem-estoque','sem compra nem contagem = sem estoque informado');
run(`state.rotinas[0].dataInicio='2026-11-01';state.compras=[{id:'c1',data:'2026-11-08',itens:[{medId:'m1',qtd:2}],updatedAt:'1'}]`);
p=run(`previsaoMedicamento(state.medicamentos[0],${AGORA})`);
confere(p.status==='acabou'&&p.divergencia===true&&run(`grupoCompra(previsaoMedicamento(state.medicamentos[0],${AGORA}),'2026-11-10')`)==='atrasada','estoque zerado e divergência = comprar já');
confere(run("inferirPorEmb('DIPIRONA 500MG 30CP')")===30&&run("inferirPorEmb('LOSARTANA C/60')")===60,'comprimidos por embalagem pela descrição');
confere(run("parseNum('1.234,56')")===1234.56&&run("parseNum('12.90')")===12.9,'parseNum');
run("registrarEquivalencia('LOSARTANA POT 50MG 30CP','Droga X','m1')");
confere(run("achaEquivalencia('losartana pot 50mg 30cp ','droga x').medId")==='m1'&&run("achaEquivalencia('losartana pot 50mg 30cp','Outra')").medId==='m1','equivalência por farmácia e geral');
confere(run("mergeStates({compras:[{id:'a',updatedAt:'1'}],farmacias:[{id:'f1'}]},{compras:[{id:'b'}]}).compras.length")===2&&run("LISTAS_ESTADO.includes('ajustesEstoque')&&LISTAS_ESTADO.includes('equivalenciasNF')"),'merge das listas novas');
confere(run("normalizarNota({itens:[{descricao:'DIPIRONA 30CP',quantidade:'2',valor:'12,90'},{descricao:'',quantidade:'1',valor:'1'}],data:'2026-11-09',farmacia:'X',numero:'1',total:'25,80'})").itens.length===1,'normalizarNota descarta item sem descrição');
run("renderPrevisao();renderComprasInicio()");
confere(prevEl.innerHTML.includes('Losartana'),'previsão desenhada');

// IA: fetch simulado com resposta no formato Gemini
run("supabaseClient={auth:{getSession:async()=>({data:{session:{access_token:'t'}}})}};supabaseUser={id:'u'};supabaseConfig={url:'https://x.supabase.co/',key:'k'};reduzirImagemReceita=async()=>'QUJD'");
let corpo; ctx.fetch=async(u,o)=>{corpo=JSON.parse(o.body);return {ok:true,status:200,headers:{get:()=>'gemini;dur=900'},json:async()=>({candidates:[{content:{parts:[{text:JSON.stringify({itens:[{nome:'Azitromicina',dosagem:'500 mg',quantidade:'3 comprimidos',posologia:'1 cp 1x ao dia',dias:'3 dias'}],data:'2026-10-24',paciente:'Amanda',medico:'Dra.',crm:'CRM-GO 11.548',hospital:'',observacoes:''})}]}}]})}};
ctx.AbortController=AbortController;
run("chamarIAReceita({},undefined)").then(x=>{console.log('IA modo enviado:',corpo.modo,'| itens:',x.itens.length,'| dias:',x.itens[0].dias,'| data:',x.data);
 ctx.fetch=async()=>({ok:false,status:504,headers:{get:()=>''},json:async()=>({error:'A IA demorou demais'})});
 return run("chamarIAReceita({},undefined)").catch(e=>console.log('erro 504 tratado:',e.message));
}).then(()=>{console.log(falhas?falhas+' falha(s)':'SMOKE OK');process.exit(falhas?1:0);});
