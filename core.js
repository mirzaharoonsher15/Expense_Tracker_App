'use strict';
// Data and money rules (the same rules as the desktop program). No screen code in this file.
const KEY='expense-tracker-v1';
const defaults=()=>({txns:[],transfers:[],savings:[],debts:[],pays:[],budgets:[],rules:[],config:{currency:'PKR',dark:false,name:'',askedName:false,pinEnabled:false,pinHash:'0',mobilePin:'',sort:'0',
 modes:['Cash','Bank/Raast','Debit Card','JazzCash','EasyPaisa','Credit Card','NayaPay','SadaPay','Online Banking','Cheque'],
 links:[['Bank/Raast','Debit Card']],
 categories:['Food','Transport','Bills','Rent','Shopping','Health','Education','Entertainment','Groceries','Salary','Pocket Money','Gift','Other'],
 keywords:['essential','monthly','family','work','shopping','urgent','gift']}});
const store={
 read(){try{return window.Android?Android.load():localStorage.getItem(KEY)}catch(e){return null}},
 write(s){if(window.Android){if(!Android.save(s))throw new Error('The phone could not save the data.')}else localStorage.setItem(KEY,s)}};
let DB=defaults(), UNDO=null, loadError='';
function load(){const s=store.read();if(!s)return;try{const d=JSON.parse(s),b=defaults();DB=Object.assign(b,d,{config:Object.assign(b.config,d.config)})}catch(e){loadError='Saved data could not be read, so nothing will be overwritten.'}}

const two=n=>String(n).padStart(2,'0');
const today=()=>{const d=new Date();return d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate())};
const nowTime=()=>{const d=new Date();return two(d.getHours())+':'+two(d.getMinutes())+':'+two(d.getSeconds())};
const daysIn=ym=>new Date(+ym.slice(0,4),+ym.slice(5,7),0).getDate();
const paisa=n=>Math.round(n*100);
const sum=(a,f)=>a.reduce((s,x)=>s+paisa(f(x)),0)/100;
const same=(a,b)=>String(a).trim().toLowerCase()===String(b).trim().toLowerCase();
const nextId=(list,letter,width=4)=>letter+String(list.reduce((m,x)=>Math.max(m,parseInt(String(x.id).slice(1),10)||0),0)+1).padStart(width,'0');
function validDate(s){if(!/^\d{4}-\d\d-\d\d$/.test(s))return false;const [y,m,d]=s.split('-').map(Number);return m>=1&&m<=12&&d>=1&&d<=new Date(y,m,0).getDate()}

const canon=(mode,db=DB)=>{const g=db.config.links.find(g=>g.some(x=>same(x,mode)));return g?g[0]:mode};
const label=(mode,db=DB)=>{const g=db.config.links.find(g=>g.some(x=>same(x,mode)));return g?g.join(' = '):mode};
const paidOf=(d,db=DB)=>sum(db.pays.filter(p=>p.debtId===d.id),p=>p.amount);
const leftOf=(d,db=DB)=>Math.max(0,(paisa(d.amount)-paisa(paidOf(d,db)))/100);

// Money in every account. Linked modes are one account. Loans move money but are not spending.
function wallets(db=DB){
 const w={};const add=(mode,v)=>{if(!mode)return;const c=canon(mode,db);const k=Object.keys(w).find(k=>same(k,c))||c;w[k]=(w[k]||0)+paisa(v)};
 db.config.modes.forEach(m=>add(m,0));
 db.txns.forEach(t=>add(t.mode,t.type==='INCOME'?t.amount:-t.amount));
 db.transfers.forEach(x=>{add(x.from,-x.amount);add(x.to,x.amount)});
 db.savings.forEach(s=>add(s.mode,s.dir==='WITHDRAW'?s.amount:-s.amount));
 db.debts.forEach(d=>add(d.mode,d.direction==='LENT'?-d.amount:d.amount));
 db.pays.forEach(p=>{const d=db.debts.find(d=>d.id===p.debtId);if(d)add(p.mode,d.direction==='LENT'?p.amount:-p.amount)});
 for(const k in w)w[k]/=100;return w}
const savingsBalance=(db=DB)=>sum(db.savings,s=>s.dir==='WITHDRAW'?-s.amount:s.amount);
const totalWallets=(db=DB)=>sum(Object.values(wallets(db)),v=>v);

// A transfer moves your own money between accounts: it is neither income nor spending.
// Older "Withdrawal" entries count as one too, when both sides (out of one account, into another) exist.
function isTransfer(t,db=DB){
 if(same(t.category,'Transfer'))return true;
 if(!/^withdraw/i.test(t.category))return false;
 return db.txns.some(x=>x.type!==t.type&&x.date===t.date&&x.amount===t.amount&&same(x.category,t.category))}

function problemWith(next){
 const a=wallets(DB),b=wallets(next);
 for(const k in b)if(b[k]<-0.004&&b[k]<(a[k]||0)-0.004)return 'Not enough balance in '+label(k,next)+' (it would become '+b[k].toFixed(2)+').';
 const s=savingsBalance(next);if(s<-0.004&&s<savingsBalance(DB)-0.004)return 'Not enough money in the savings wallet.';
 return ''}
// Every change goes through here: it is refused if a balance would go negative, and it can be undone.
function commit(what,change,check=true){
 if(loadError)throw new Error(loadError);
 const next=JSON.parse(JSON.stringify(DB));change(next);
 if(check){const p=problemWith(next);if(p)throw new Error(p)}
 store.write(JSON.stringify(next));UNDO={what,data:DB};DB=next}
function undo(){if(!UNDO)return;store.write(JSON.stringify(UNDO.data));DB=UNDO.data;UNDO=null}

function runRecurring(){
 const date=today(),month=date.slice(0,7),day=+date.slice(8),done=[],skipped=[];
 for(const r of DB.rules){const due=Math.min(r.day,daysIn(month));if(r.last>=month||day<due)continue;
  try{commit('recurring payment',n=>{n.txns.push({id:nextId(n.txns,'T'),date:month+'-'+two(due),time:nowTime(),type:'EXPENSE',category:r.category,mode:r.mode,tags:'recurring',desc:r.title,amount:r.amount});n.rules.find(x=>x.id===r.id).last=month});done.push(r.title)}
  catch(e){skipped.push(r.title)}}
 if(done.length||skipped.length)UNDO=null;return {done,skipped}}

// Budget pace: the month counts from the first transaction, and each tracked day adds limit / days-in-month.
function budgetStatus(b,month=today().slice(0,7),ref=today()){
 const first=DB.txns.map(t=>t.date).filter(validDate).sort()[0],dim=daysIn(month);
 const start=first&&first.slice(0,7)===month?+first.slice(8):1;
 const end=month<ref.slice(0,7)?dim:month>ref.slice(0,7)?0:+ref.slice(8);
 const days=Math.max(0,end-start+1),daily=b.limit/dim,allowed=Math.round(daily*days*100)/100;
 const spent=sum(DB.txns.filter(t=>t.type==='EXPENSE'&&!isTransfer(t)&&t.date.startsWith(month)&&same(t.category,b.category)),t=>t.amount);
 const periodLimit=daily*(dim-start+1);
 const state=spent>allowed+0.005?'bad':spent>=allowed*(b.threshold||0.8)&&spent>0?'warn':'good';
 return {spent,allowed,daily,days,start,periodLimit,state,safe:Math.max(0,periodLimit-spent)/Math.max(1,dim-end+1)}}

function unusual(){
 const g={};DB.txns.filter(t=>t.type==='EXPENSE'&&!isTransfer(t)).forEach(t=>(g[t.category.trim().toLowerCase()]||=[]).push(t));
 const out=[];for(const list of Object.values(g)){if(list.length<4)continue;
  for(const t of list){const rest=list.filter(x=>x!==t).map(x=>x.amount),m=rest.reduce((a,b)=>a+b,0)/rest.length,
   sd=Math.sqrt(rest.reduce((a,b)=>a+(b-m)**2,0)/rest.length);if(t.amount>m+2*sd&&t.amount>m*1.5)out.push({t,mean:m})}}
 return out}

// ---------- CSV and ZIP (same files as the desktop program's data folder) ----------
const FILES={
 'transactions.csv':['txns',['TxnID','Date','Time','Type','Category','PaymentMode','Tags','Description','Amount'],['id','date','time','type','category','mode','tags','desc','amount']],
 'transfers.csv':['transfers',['ID','Date','Time','FromAccount','ToAccount','Amount','Note'],['id','date','time','from','to','amount','note']],
 'savings.csv':['savings',['ID','Date','Time','Direction','PaymentMode','Amount','Note'],['id','date','time','dir','mode','amount','note']],
 'debts.csv':['debts',['ID','Person','Direction','Amount','PaymentMode','Date','DueDate','Note'],['id','person','direction','amount','mode','date','due','note']],
 'debt_payments.csv':['pays',['ID','DebtID','Date','Amount','PaymentMode','Note'],['id','debtId','date','amount','mode','note']],
 'budgets.csv':['budgets',['Category','MonthlyLimit','AlertThreshold'],['category','limit','threshold']],
 'recurring.csv':['rules',['RuleID','Title','Category','PaymentMode','Amount','BillingDay','LastProcessedMonth'],['id','title','category','mode','amount','day','last']],
 'config.csv':['config',['Key','Value'],[]]};
function parseCsv(text){
 const rows=[];let row=[],cell='',q=false;text=text.replace(/^\uFEFF/,'');
 for(let i=0;i<text.length;i++){const c=text[i];
  if(q){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++}else q=false}else cell+=c}
  else if(c==='"')q=true;else if(c===','){row.push(cell);cell=''}
  else if(c==='\n'){row.push(cell);rows.push(row);row=[];cell=''}else if(c!=='\r')cell+=c}
 if(cell!==''||row.length){row.push(cell);rows.push(row)}
 return rows.filter(r=>r.some(x=>x!==''))}
const toCsv=rows=>'\uFEFF'+rows.map(r=>r.map(v=>{v=String(v??'');return /[",\r\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v}).join(',')).join('\r\n')+'\r\n';
function fixDate(s){s=s.trim();if(!s||validDate(s))return s;const p=s.split(/[\/.\-]/).map(Number);if(p.length!==3||p.some(isNaN))return s;
 let [y,m,d]=p;if(p[0]<=31&&p[2]>31)[d,m,y]=p;const out=y+'-'+two(m)+'-'+two(d);return validDate(out)?out:s}
function readConfig(rows,cfg){
 const lists={category:[],keyword:[],mode:[],link:[]};let linked=false;
 for(const [k,v] of rows){if(k==='currency')cfg.currency=v;else if(k==='name'){cfg.name=v;cfg.askedName=true}else if(k==='pinEnabled')cfg.pinEnabled=v==='1';else if(k==='pinHash')cfg.pinHash=v;else if(k==='sort')cfg.sort=v;
  else if(k==='linksSaved')linked=true;else if(lists[k]&&v)lists[k].push(v)}
 if(lists.category.length)cfg.categories=lists.category;if(lists.keyword.length)cfg.keywords=lists.keyword;if(lists.mode.length)cfg.modes=lists.mode;
 if(linked)cfg.links=lists.link.map(x=>x.split('|')).filter(g=>g.length>1)}
// Replaces the tables for the files given; files that are not given stay as they are.
function importFiles(files){
 const names=Object.keys(files).filter(n=>FILES[n]);if(!names.length)throw new Error('No Expense Tracker data files were found.');
 const count={};
 commit('import',next=>{if(files['transactions.csv']&&!files['transfers.csv'])next.transfers=[]; // replacing transactions replaces transfers too
  for(const n of names){const [key,head,fields]=FILES[n],rows=parseCsv(files[n]);
   if(!rows.length||rows[0].join()!==head.join())throw new Error(n+' does not have the expected columns.');
   const body=rows.slice(1);
   if(key==='config'){readConfig(body,next.config);continue}
   next[key]=body.map((r,i)=>{if(r.length<fields.length)throw new Error(n+': line '+(i+2)+' is damaged.');
    const o={};fields.forEach((f,j)=>{let v=r[j];if(['amount','limit','threshold','day'].includes(f)){v=Number(v);if(!isFinite(v))throw new Error(n+': line '+(i+2)+' has a bad number.')}
     if(f==='date'||f==='due')v=fixDate(v);if(f==='type')v=v.toUpperCase();o[f]=v});return o});
   count[n]=body.length}
  for(const x of [...next.txns,...next.debts,...next.pays,...next.savings])if(x.mode&&!next.config.modes.some(m=>same(m,x.mode)))next.config.modes.push(x.mode);
  for(const t of next.txns)if(t.category&&!same(t.category,'Transfer')&&!next.config.categories.some(c=>same(c,t.category)))next.config.categories.push(t.category)},false);
 return count}
function exportFiles(){
 const out={},c=DB.config,money=v=>Number(v).toFixed(2);
 for(const [n,[key,head,fields]] of Object.entries(FILES)){
  if(key==='config')out[n]=toCsv([head,['currency',c.currency],['name',c.name],['pinEnabled',c.pinEnabled?'1':'0'],['pinHash',c.pinHash],['sort',c.sort],
   ...c.categories.map(x=>['category',x]),...c.keywords.map(x=>['keyword',x]),...c.modes.map(x=>['mode',x]),['linksSaved','1'],...c.links.map(g=>['link',g.join('|')])]);
  else out[n]=toCsv([head,...DB[key].map(o=>fields.map(f=>['amount','limit','threshold'].includes(f)?money(o[f]):o[f]))])}
 return out}
const CRC=[...Array(256)].map((_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0});
const crc32=b=>{let c=~0;for(const x of b)c=CRC[(c^x)&255]^(c>>>8);return ~c>>>0};
function makeZip(files){
 const parts=[],central=[];let off=0;const enc=new TextEncoder();
 const head=(size,f)=>{const v=new DataView(new ArrayBuffer(size));f(v);return new Uint8Array(v.buffer)};
 for(const [name,text] of Object.entries(files)){const n=enc.encode(name),d=enc.encode(text),crc=crc32(d);
  const common=(v,at)=>{v.setUint16(at,20,true);v.setUint16(at+10,0x21,true);v.setUint32(at+10,crc,true)};
  const local=head(30,v=>{v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(12,0x21,true);v.setUint32(14,crc,true);v.setUint32(18,d.length,true);v.setUint32(22,d.length,true);v.setUint16(26,n.length,true)});
  central.push(head(46,v=>{v.setUint32(0,0x02014b50,true);v.setUint16(4,20,true);v.setUint16(6,20,true);v.setUint16(14,0x21,true);v.setUint32(16,crc,true);v.setUint32(20,d.length,true);v.setUint32(24,d.length,true);v.setUint16(28,n.length,true);v.setUint32(42,off,true)}),n);
  parts.push(local,n,d);off+=30+n.length+d.length}
 const size=central.reduce((s,a)=>s+a.length,0),count=Object.keys(files).length;
 const end=head(22,v=>{v.setUint32(0,0x06054b50,true);v.setUint16(8,count,true);v.setUint16(10,count,true);v.setUint32(12,size,true);v.setUint32(16,off,true)});
 const all=[...parts,...central,end],out=new Uint8Array(all.reduce((s,a)=>s+a.length,0));let p=0;for(const a of all){out.set(a,p);p+=a.length}return out}
// One Excel workbook with a tab for every data file, plus the current balances.
function makeXlsx(){
 const xml=s=>String(s??'').replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu,'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
 const names={txns:'Transactions',transfers:'Transfers',savings:'Savings',debts:'Debts',pays:'Debt Repayments',budgets:'Budgets',rules:'Recurring',config:'Settings'};
 const csv=exportFiles();
 const sheets=Object.entries(FILES).map(([file,[key,head,fields]])=>{let rows=parseCsv(csv[file]);
  if(key==='config')rows=rows.filter(r=>!/^pin/.test(r[0])); // the PIN never goes into a sheet
  else rows=[head,...DB[key].map(o=>fields.map(f=>['amount','limit','threshold','day'].includes(f)?Number(o[f]):o[f]))];
  return [names[key],rows]});
 sheets.unshift(['Balances',[['Account','Balance'],...Object.entries(wallets()).map(([k,v])=>[label(k),v]),['Savings wallet',savingsBalance()],['Total money',(paisa(totalWallets())+paisa(savingsBalance()))/100]]]);
 const col=i=>String.fromCharCode(65+i),top='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
 const sheet=rows=>`${top}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><cols>${rows[0].map((h,i)=>`<col min="${i+1}" max="${i+1}" width="${Math.min(45,Math.max(10,...rows.map(r=>String(r[i]??'').length+3)))}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.map((r,y)=>`<row r="${y+1}">${r.map((v,x)=>typeof v==='number'?`<c r="${col(x)}${y+1}" s="2"><v>${v}</v></c>`:`<c r="${col(x)}${y+1}" t="inlineStr"${y?'':' s="1"'}><is><t xml:space="preserve">${xml(v)}</t></is></c>`).join('')}</row>`).join('')}</sheetData></worksheet>`;
 const R='http://schemas.openxmlformats.org/officeDocument/2006/relationships',P='http://schemas.openxmlformats.org/package/2006/',T='application/vnd.openxmlformats-officedocument.spreadsheetml.';
 const files={'[Content_Types].xml':`${top}<Types xmlns="${P}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${T}sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${T}styles+xml"/>${sheets.map((s,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="${T}worksheet+xml"/>`).join('')}</Types>`,
  '_rels/.rels':`${top}<Relationships xmlns="${P}relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
  'xl/workbook.xml':`${top}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${R}"><sheets>${sheets.map(([n],i)=>`<sheet name="${n}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`,
  'xl/_rels/workbook.xml.rels':`${top}<Relationships xmlns="${P}relationships">${sheets.map((s,i)=>`<Relationship Id="rId${i+1}" Type="${R}/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length+1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`,
  'xl/styles.xml':`${top}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf fontId="1" applyFont="1"/><xf numFmtId="4" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`};
 sheets.forEach(([,rows],i)=>files[`xl/worksheets/sheet${i+1}.xml`]=sheet(rows));
 return makeZip(files)}
async function readZip(buf){
 const b=new Uint8Array(buf),v=new DataView(buf),dec=new TextDecoder(),out={};
 let e=b.length-22;while(e>=0&&v.getUint32(e,true)!==0x06054b50)e--;if(e<0)throw new Error('This is not a zip file.');
 let p=v.getUint32(e+16,true);
 for(let i=0;i<v.getUint16(e+10,true);i++){const method=v.getUint16(p+10,true),size=v.getUint32(p+20,true),nl=v.getUint16(p+28,true),lo=v.getUint32(p+42,true);
  const path=dec.decode(b.slice(p+46,p+46+nl)),name=path.split(/[\/\\]/).pop().toLowerCase();
  p+=46+nl+v.getUint16(p+30,true)+v.getUint16(p+32,true);
  if(!FILES[name]||/backup|view/i.test(path))continue;
  const at=lo+30+v.getUint16(lo+26,true)+v.getUint16(lo+28,true);let d=b.slice(at,at+size);
  if(method===8)d=new Uint8Array(await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  out[name]=dec.decode(d)}
 return out}
