// POST /api/ia {codigo}; GEMINI_API_KEY so na Vercel.
const MODELOS_GEMINI=["gemini-3.5-flash-lite","gemini-3.8-flash","gemini-3.6-flash","gemini-2.5-flash-lite"],MODELO_GEMINI_PADRAO=MODELOS_GEMINI[0];
const modelosGemini=()=>[...new Set([process.env.GEMINI_MODEL,...MODELOS_GEMINI].filter(Boolean))];
const L=(v,n)=>String(v??"").replace(/\s+/g," ").trim().slice(0,n);
function validarCandidatos(b){if(!Array.isArray(b))return[];const v=new Set(),s=[];
for(const i of b){if(!i||typeof i!="object")continue;const m=L(i.marca,60),c=L(i.codigo,40);let f;
try{f=new URL(L(i.fonte,500))}catch(e){continue}
if(!m||!/^[\w ./-]+$/.test(c)||!/\d/.test(c))continue;
if(/hifi/i.test(m)&&/^HF\d+$/i.test(c.replace(/\W/g,"")))continue;
if(f.protocol!="https:"||/(google|bing|duckduckgo|youtube|yahoo)\.com$/.test(f.hostname))continue;
const k=(m+c).toUpperCase();if(v.has(k))continue;v.add(k);
s.push({marca:m,codigo:c,fonte:f.href,trecho:L(i.trecho||i.obs,240)});if(s.length>=8)break}return s}
function extrairJson(t){t=String(t||"").replace(/```(?:json)?/gi,"");const a=t.indexOf("{"),b=t.lastIndexOf("}");
if(a<0||b<=a)return null;try{return JSON.parse(t.slice(a,b+1))}catch(e){return null}}
async function chamar(cod,chave,modelo,prazo){
const erro=d=>Object.assign(new Error(),{erroProvedor:modelo+" "+d}),resta=prazo-Date.now();
if(resta<=0)throw erro("timeout");
const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),Math.min(2e4,resta));
try{const r=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+encodeURIComponent(modelo)+":generateContent",
{method:"POST",signal:ctl.signal,headers:{"Content-Type":"application/json","x-goog-api-key":chave},
body:JSON.stringify({tools:[{google_search:{}}],contents:[{parts:[{text:
`Filtro "${cod}" fora da base. Busque equivalentes em catalogos/fabricantes (Tecfil,Wega,Mahle,Mann,Donaldson,Fleetguard,Hengst,UFI,Hifi). NAO invente: so com fonte concreta, URL https do catalogo/fabricante, nunca busca; sem fonte, lista vazia. SOMENTE JSON: {"candidatos":[{"marca":"...","codigo":"...","fonte":"https://...","trecho":"curto"}]}`}]}]})});
if(!r.ok)throw Object.assign(erro(r.status),{status:r.status});
const d=await r.json(),p=d?.candidates?.[0]?.content?.parts;
return validarCandidatos(extrairJson(Array.isArray(p)?p.map(x=>x.text||"").join("\n"):"")?.candidatos);
}catch(e){if(e.erroProvedor)throw e;throw erro(e.name=="AbortError"?"timeout":"rede")}finally{clearTimeout(timer)}}
async function chamarGroq(cod,chave,prazo,modeloGroq="groq/compound"){
const erro=d=>Object.assign(new Error(),{erroProvedor:"groq/compound "+d}),resta=prazo-Date.now();
if(resta<=0)throw erro("timeout");
const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),Math.min(3e4,resta));
try{const r=await fetch("https://api.groq.com/openai/v1/chat/completions",
{method:"POST",signal:ctl.signal,headers:{"Content-Type":"application/json",Authorization:"Bearer "+chave},
body:JSON.stringify({model:process.env.GROQ_MODEL||modeloGroq,temperature:0,messages:[{role:"user",content:
`Filtro "${cod}" fora da base. Busque na web equivalentes em catalogos/fabricantes (Tecfil,Wega,Mahle,Mann,Donaldson,Fleetguard,Hengst,UFI,Hifi). NAO invente: so com fonte concreta, URL https do catalogo/fabricante, nunca pagina de busca; sem fonte, lista vazia. SOMENTE JSON: {"candidatos":[{"marca":"...","codigo":"...","fonte":"https://...","trecho":"curto"}]}`}]})});
if(!r.ok)throw Object.assign(erro(r.status),{status:r.status});
const d=await r.json();
return verificarFontes(validarCandidatos(extrairJson(d?.choices?.[0]?.message?.content)?.candidatos),cod,prazo);
}catch(e){if(e.erroProvedor)throw e;throw erro(e.name=="AbortError"?"timeout":"rede")}finally{clearTimeout(timer)}}
async function verificarFontes(cands,cod,prazo){
const normC=c=>String(c).toUpperCase().replace(/\s+/g,"").trim();
const uteis=cands.filter(c=>normC(c.codigo)!==normC(cod));
const ok=await Promise.all(uteis.map(async c=>{
try{const ctl=new AbortController(),t=setTimeout(()=>ctl.abort(),8000);
const r=await fetch(c.fonte,{signal:ctl.signal,redirect:"follow",headers:{"User-Agent":"Mozilla/5.0"}});
clearTimeout(t);if(!r.ok)return null;
const txt=(await r.text()).toUpperCase().replace(/\s+/g,"").trim();
return txt.includes(normC(c.codigo))?c:null}catch(e){return null}}));
return ok.filter(Boolean)}
async function handler(req,res){const J=(c,o)=>res.status(c).json(o);if(req.method!="POST")return J(405,{erro:"Use POST {codigo}"});
let corpo=req.body;if(typeof corpo=="string"){try{corpo=JSON.parse(corpo)}catch(e){corpo={}}}
const cod=L(corpo?.codigo,40).toUpperCase();
if(!/[A-Z0-9]/.test(cod))return J(400,{erro:"Informe o código do filtro"});
const chave=process.env.GEMINI_API_KEY,groq=process.env.GROQ_API_KEY;
if(!chave&&!groq)return J(200,{configurada:false,provedor:null,navega:false,candidatos:[],
aviso:"Falta cadastrar GEMINI_API_KEY ou GROQ_API_KEY na Vercel."});
const base={configurada:true,provedor:"Gemini com busca do Google",navega:true},prazo=Date.now()+5e4;let ultimo;
for(const modelo of chave?modelosGemini():[]){try{const candidatos=await chamar(cod,chave,modelo,prazo);
return J(200,{...base,candidatos,aviso:candidatos.length?
"Candidato da internet, não confirmado na base. Confira na fonte antes de vender.":
"A IA não achou candidato com fonte. Não vamos inventar um similar."});
}catch(e){ultimo=e;if(e.status!=429&&e.status!=404)break}}
if(groq){for(const mg of ["groq/compound","groq/compound-mini","openai/gpt-oss-120b"]){try{const candidatos=await chamarGroq(cod,groq,prazo,mg);
return J(200,{configurada:true,provedor:"Groq com busca na web",navega:true,candidatos,aviso:candidatos.length?
"Candidato da internet, não confirmado na base. Confira na fonte antes de vender.":
"A IA não achou candidato com fonte. Não vamos inventar um similar."});
}catch(e){ultimo=e;if(e.status!=404&&e.status!=429)break}}}
const tec=/^[A-Za-z0-9._/-]+ (\d{3}|timeout|rede)$/.test(ultimo?.erroProvedor||"")?ultimo.erroProvedor:MODELO_GEMINI_PADRAO+" rede";
return J(200,{...base,candidatos:[],erroProvedor:tec,aviso:tec.endsWith(" 429")?
"A IA bateu no limite de uso (cota). Use os parecidos da base ou peça investigação.":
"A IA de internet não respondeu agora. Use os parecidos da base ou peça investigação."})}
module.exports=handler;
Object.assign(module.exports,{validarCandidatos,extrairJson,MODELO_GEMINI_PADRAO,MODELOS_GEMINI,modelosGemini});
