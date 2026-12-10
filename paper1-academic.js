/* Paper 1 academic library. Independent of the flashcard database. */
(() => {
'use strict';
const SCHEMA='paper1.academic.v1', SLOT='recallpro-paper1-pending-v1';
const LANG=['English','Marathi'], IMP=['Unaudited','Very Important','Important','Moderate','Low'], STATUS=['Not started','In progress','Completed'], KEY=['unverified','provisional','official-final','withdrawn'];
const intervals=[1,3,7,15,30];
const empty=()=>({revision:0,topics:[],receipts:[]});
const norm=v=>v.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
function str(v,max=5000){if(typeof v!=='string'||!v.trim()||v.length>max)throw Error('Missing or invalid text field.');return v.trim();}
function id(v){v=str(v,160);if(!/^[A-Za-z0-9][A-Za-z0-9._:-]*$/.test(v))throw Error('Invalid stable identifier.');return v;}
function choice(v,allowed){if(!allowed.includes(v))throw Error('Unsupported value: '+v);return v;}
function arr(v,max){if(!Array.isArray(v)||v.length>max)throw Error('Invalid or oversized list.');return v;}
function topicKey(t){return JSON.stringify([t.language,norm(t.chapter),norm(t.topic)]);}
function questionKey(q){return JSON.stringify([norm(q.paper),norm(q.number)]);}
function validateQuestion(q){
 if(!q||typeof q!=='object')throw Error('Invalid PYQ.');
 const options=arr(q.options,12).map(x=>str(x,3000));
 if(options.length<2)throw Error('Original options required.');
 const key=choice(q.keyStatus||'unverified',KEY);
 const answer=q.answer==null?null:q.answer;
 if(answer!==null&&(!Number.isInteger(answer)||answer<1||answer>options.length))throw Error('Answer must be the original option number.');
 if(key==='official-final'&&answer===null)throw Error('Official final key requires answer.');
 const keySource=q.keySource?str(q.keySource,1000):'';
 if(key!=='unverified'&&!keySource)throw Error('Key source required.');
 if(key==='withdrawn'&&answer!==null)throw Error('Withdrawn question cannot have an answer.');
 return {paper:str(q.paper,240),number:str(q.number,80),source:str(q.source,1000),stem:str(q.stem,10000),options,keyStatus:key,answer,keySource,explanation:q.explanation?str(q.explanation,8000):''};
}
function validateTopic(t){
 if(!t||typeof t!=='object')throw Error('Invalid topic.');
 const importance=choice(t.importance||'Unaudited',IMP);
 const importanceEvidence=t.importanceEvidence?str(t.importanceEvidence,2000):'';
 if(importance!=='Unaudited'&&!importanceEvidence)throw Error('Importance requires evidence.');
 return {id:id(t.id),language:choice(t.language,LANG),chapter:str(t.chapter,200),topic:str(t.topic,200),source:str(t.source,1500),
  order:Number.isInteger(t.order)&&t.order>=0?t.order:999999,importance,importanceEvidence,
  notes:arr(t.notes||[],100).map(n=>str(n,8000)),pyqs:arr(t.pyqs||[],150).map(validateQuestion)};
}
function mergeAcademic(state,batch){
 if(!batch||batch.schema!==SCHEMA)throw Error('Expected '+SCHEMA+'.');
 const bid=id(batch.batchId);
 if(state.receipts.some(r=>r.id===bid))throw Error('Batch already applied. Use a new ID only for an intentional correction.');
 const rows=arr(batch.topics,100);if(!rows.length)throw Error('At least one topic required.');
 const topics=state.topics.slice(), seen=new Set(),counts={added:0,updated:0,unchanged:0,pyqs:0};
 for(const raw of rows){
  const t=validateTopic(raw);if(seen.has(t.id))throw Error('Duplicate topic ID in batch.');seen.add(t.id);
  const pos=topics.findIndex(x=>x.id===t.id);
  if(topics.some(x=>x.id!==t.id&&topicKey(x)===topicKey(t)))throw Error('Topic already exists under another ID: '+t.topic);
  const old=pos<0?null:topics[pos];
  if(old&&topicKey(old)!==topicKey(t))throw Error('Topic ID points to a different chapter/topic: '+t.id);
  const notes=[...new Set([...(old?.notes||[]),...t.notes])];
  const questions=new Map((old?.pyqs||[]).map(q=>[questionKey(q),q]));
  for(const q of t.pyqs){
    const k=questionKey(q),prior=questions.get(k);
    if(prior&&JSON.stringify(prior)!==JSON.stringify(q))throw Error('Conflicting PYQ: '+q.paper+' Q'+q.number+'. Review before replacing original data.');
    if(!prior){questions.set(k,q);counts.pyqs++;}
  }
  const next={...t,notes,pyqs:[...questions.values()],sources:[...new Set([...(old?.sources||[old?.source].filter(Boolean)),t.source])],
   status:old?.status||'Not started',lastRevision:old?.lastRevision||null,nextRevision:old?.nextRevision||null,revisionStep:old?.revisionStep||0,history:old?.history||[]};
  // Unspecified importance/order must not erase an earlier recorded assessment.
  if(old&&raw.importance===undefined){next.importance=old.importance;next.importanceEvidence=old.importanceEvidence;}
  if(old&&raw.order===undefined)next.order=old.order;
  if(old){topics[pos]=next;counts[JSON.stringify(old)===JSON.stringify(next)?'unchanged':'updated']++;}
  else{topics.push(next);counts.added++;}
 }
 return {out:{revision:state.revision,topics,receipts:[...state.receipts,{id:bid,at:new Date().toISOString(),counts}]},counts};
}
function dayISO(d){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');}
function plusDays(day,n){const [y,m,d]=day.split('-').map(Number);return dayISO(new Date(y,m-1,d+n,12));}
function changeStatus(t,status,today){
 choice(status,STATUS);
 return {...t,status,nextRevision:status==='Completed'?(t.nextRevision||plusDays(today,1)):null,revisionStep:status==='Completed'?t.revisionStep:0};
}
function review(t,outcome,today){
 if(t.status!=='Completed')throw Error('Complete the topic before recording revision.');
 choice(outcome,['Successful','Needs revision']);
 if(t.lastRevision===today)throw Error('A revision was already recorded today.');
 const step=outcome==='Successful'?Math.min((t.revisionStep||0)+1,intervals.length-1):0;
 return {...t,lastRevision:today,nextRevision:plusDays(today,intervals[step]),revisionStep:step,history:[...t.history,{date:today,outcome}]};
}
function metrics(topics,today){return {total:topics.length,complete:topics.filter(t=>t.status==='Completed').length,due:topics.filter(t=>t.status==='Completed'&&t.nextRevision&&t.nextRevision<=today).length,pyqs:topics.reduce((n,t)=>n+t.pyqs.length,0)};}
if(typeof document==='undefined')return;
// Separate small IndexedDB store: academic edits never rewrite the flashcard archive.
let database,state=empty(),busy=false,staged=null,language='English',filter='all',query='';
const $=x=>document.getElementById(x);
function openDB(){return new Promise((resolve,reject)=>{const r=indexedDB.open('recallpro-paper1-academic-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('state');r.onsuccess=()=>{r.result.onversionchange=()=>r.result.close();resolve(r.result);};r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('Close other tabs to open academic storage.'));});}
function load(){return new Promise((resolve,reject)=>{const tx=database.transaction('state','readonly'),r=tx.objectStore('state').get('current');tx.oncomplete=()=>resolve(r.result||empty());tx.onabort=()=>reject(tx.error||Error('Read failed.'));});}
function save(next){return new Promise((resolve,reject)=>{const tx=database.transaction('state','readwrite'),store=tx.objectStore('state'),r=store.get('current');let conflict=false;const value={...next,revision:state.revision+1};r.onsuccess=()=>{if((r.result?.revision||0)!==state.revision){conflict=true;tx.abort();return;}store.put(value,'current');};tx.oncomplete=()=>resolve(value);tx.onabort=()=>reject(Error(conflict?'Another tab changed the academic library. Close and reopen this screen.':'Academic save failed. Existing data was not replaced.'));});}
const el=(tag,cls='',text='')=>{const n=document.createElement(tag);n.className=cls;n.textContent=text;return n;};
const btn=(label,fn,primary=false)=>{const b=el('button','p1LibButton'+(primary?' p1LibPrimary':''),label);b.type='button';b.onclick=fn;return b;};
const tell=s=>{$('p1AcadMessage').textContent=s;};
const fmt=d=>d||'Not recorded';
function setBusy(v){busy=v;$('p1AcadClose').disabled=v;$('p1AcadPreview').disabled=v;$('p1AcadSave').disabled=v||!staged;$('p1AcadText').disabled=v;$('p1AcadFile').disabled=v;}
async function mutate(next){
 if(busy)return;setBusy(true);
 try{state=await save(next);staged=null;render();tell('Saved on this device.');}catch(e){tell(e.message);}
 finally{setBusy(false);}
}
function render(){
 const today=dayISO(new Date()),all=state.topics.filter(t=>t.language===language),m=metrics(all,today);
 $('p1AcadEnglish').setAttribute('aria-pressed',String(language==='English'));$('p1AcadMarathi').setAttribute('aria-pressed',String(language==='Marathi'));
 const stats=$('p1AcadStats');stats.replaceChildren();
 for(const [label,n] of [['Tracked topics',m.total],['Completed',m.complete],['Revision due',m.due],['PYQ links',m.pyqs]]){const a=el('div','p1LibStat');a.append(el('b','',String(n)),el('span','',label));stats.append(a);}
 $('p1AcadProgress').textContent=m.total?m.complete+' / '+m.total+' tracked topics completed':'No topics imported yet';
 $('p1AcadFill').style.width=(m.total?100*m.complete/m.total:0)+'%';
 const q=norm(query), chapters=new Map(),visible=all.filter(t=>(filter==='all'||filter==='pending'&&t.status!=='Completed'||filter==='due'&&t.status==='Completed'&&t.nextRevision&&t.nextRevision<=today||filter==='important'&&['Very Important','Important'].includes(t.importance))&&(!q||norm(t.chapter+' '+t.topic+' '+t.notes.join(' ')).includes(q)));
 for(const t of [...visible].sort((a,b)=>a.order-b.order||a.chapter.localeCompare(b.chapter)||a.topic.localeCompare(b.topic))){if(!chapters.has(t.chapter))chapters.set(t.chapter,[]);chapters.get(t.chapter).push(t);}
 const root=$('p1AcadChapters');root.replaceChildren();
 if(!chapters.size)root.append(el('p','p1LibEmpty',all.length?'No topics match this filter.':'Import your audited syllabus from ChatGPT. Nothing is prefilled or marked complete.'));
 for(const [chapter,topics] of chapters){
   const box=el('details','p1AcadChapter'),summary=el('summary','',chapter+' · '+topics.filter(t=>t.status==='Completed').length+'/'+topics.length+' complete');box.append(summary);
   if(query||filter!=='all')box.open=true;
   for(const t of topics){
    const d=el('details','p1AcadTopic'),head=el('summary','',t.topic);d.append(head);
    const meta=el('p','p1LibMuted',t.importance+' · '+t.status+' · '+t.pyqs.length+' PYQs');d.append(meta);
    if(t.importanceEvidence)d.append(el('p','p1LibMuted','Importance basis: '+t.importanceEvidence));
    d.append(el('p','p1LibMuted','Source: '+(t.sources||[t.source]).join(' | ')));
    const a=el('div','p1LibActions'),select=el('select','p1AcadSelect');
    select.setAttribute('aria-label','Learning status for '+t.topic);
    for(const status of STATUS){const o=el('option','',status);o.value=status;select.append(o);}select.value=t.status;
    select.onchange=()=>{if(busy){select.value=t.status;return;}void mutate({...state,topics:state.topics.map(x=>x.id===t.id?changeStatus(x,select.value,today):x)});};
    a.append(select);d.append(a);
    d.append(el('p','p1LibMuted','Last revision: '+fmt(t.lastRevision)+' · Next: '+fmt(t.nextRevision)));
    if(t.status==='Completed'){const rev=el('div','p1LibActions');for(const o of ['Successful','Needs revision']){const b=btn(o,()=>{try{void mutate({...state,topics:state.topics.map(x=>x.id===t.id?review(x,o,today):x)});}catch(e){tell(e.message);}});b.disabled=t.lastRevision===today;rev.append(b);}d.append(rev);}
    const ns=el('details','p1AcadDetail');ns.append(el('summary','','Notes · '+t.notes.length));for(const n of t.notes)ns.append(el('p','p1AcadText',n));if(!t.notes.length)ns.append(el('p','p1LibMuted','No notes imported.'));d.append(ns);
    const ps=el('details','p1AcadDetail');ps.append(el('summary','','Past questions · '+t.pyqs.length));
    for(const p of t.pyqs){const pq=el('details','p1AcadQuestion');pq.append(el('summary','',p.paper+' · Q'+p.number),el('p','p1AcadText',p.stem));const ol=el('ol','');p.options.forEach(o=>ol.append(el('li','p1AcadText',o)));pq.append(ol,el('p','p1LibMuted','Key: '+p.keyStatus+(p.answer?' · Option '+p.answer:'')+(p.keySource?' · '+p.keySource:'')),el('p','p1LibMuted','Paper source: '+p.source));if(p.explanation)pq.append(el('p','p1AcadText',p.explanation));ps.append(pq);}if(!t.pyqs.length)ps.append(el('p','p1LibMuted','No audited PYQs imported.'));d.append(ps);
    const h=el('details','p1AcadDetail');h.append(el('summary','','Revision history · '+t.history.length));for(const x of t.history)h.append(el('p','p1LibMuted',x.date+' · '+x.outcome));d.append(h);box.append(d);
   }root.append(box);
 }
}
function preview(){
 staged=null;$('p1AcadSave').disabled=true;
 try{const raw=$('p1AcadText').value;if(raw.length>600000)throw Error('Batch too large; split it into smaller batches.');const packet=JSON.parse(raw);const result=mergeAcademic(state,packet);staged={...result,batchId:packet.batchId};const c=result.counts;tell(c.added+' new topics · '+c.updated+' updated · '+c.unchanged+' unchanged · '+c.pyqs+' new PYQ links. Review and save.');$('p1AcadSave').disabled=false;}
 catch(e){tell(e.message);}
}
async function open(queued=false){
 const dialog=$('p1AcadDialog');if(dialog.open)return;
 if($('p1LibraryDialog').open)$('p1LibraryDialog').close();
 if($('p1Dialog').open)return;
 dialog.showModal();setBusy(true);tell('Opening academic library…');
 try{database=database||await openDB();state=await load();staged=null;render();tell('');if(queued){$('p1AcadText').value=sessionStorage.getItem(SLOT)||'';$('p1AcadImport').open=true;preview();}}
 catch(e){tell(e.message||'Academic storage unavailable.');}
 finally{setBusy(false);}
}
$('p1Academic').onclick=()=>void open();$('p1AcadFromLibrary').onclick=()=>void open();
$('p1AcadClose').onclick=()=>{if(!busy)$('p1AcadDialog').close();};
$('p1AcadDialog').addEventListener('cancel',e=>{if(busy)e.preventDefault();});
$('p1AcadEnglish').onclick=()=>{language='English';render();};$('p1AcadMarathi').onclick=()=>{language='Marathi';render();};
$('p1AcadQuery').oninput=e=>{query=e.target.value;render();};$('p1AcadFilter').onchange=e=>{filter=e.target.value;render();};
$('p1AcadText').oninput=()=>{staged=null;$('p1AcadSave').disabled=true;};
$('p1AcadFile').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{if(f.size>600000)throw Error('Batch too large.');$('p1AcadText').value=await f.text();preview();}catch(err){tell(err.message);}finally{e.target.value='';}};
$('p1AcadPreview').onclick=preview;
$('p1AcadSave').onclick=async()=>{if(!staged||busy||!database)return;const work=staged;setBusy(true);try{state=await save(work.out);staged=null;try{const p=JSON.parse(sessionStorage.getItem(SLOT)||'null');if(p?.batchId===work.batchId)sessionStorage.removeItem(SLOT);}catch{}$('p1AcadText').value='';$('p1AcadImport').open=false;render();tell('Academic batch saved.');}catch(e){tell(e.message);}finally{setBusy(false);}};
$('p1AcadExport').onclick=()=>{if(!database||busy)return;const url=URL.createObjectURL(new Blob([JSON.stringify({format:'paper1.academic.backup.v1',state},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='RecallPro-Paper1-academic-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);};
function boot(){if($('storageGate'))return false;try{if(JSON.parse(sessionStorage.getItem(SLOT)||'null')?.schema===SCHEMA)void open(true);}catch{}return true;}
if(!boot()){const observer=new MutationObserver(()=>{if(boot())observer.disconnect();});observer.observe(document.body,{childList:true,subtree:true});}
})();