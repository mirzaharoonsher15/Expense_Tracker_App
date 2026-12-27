'use strict';
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>(n<0?'-':'')+Math.abs(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const money=n=>esc(DB.config.currency)+' '+fmt(n);
const nice=d=>validDate(d)?new Date(d+'T12:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):esc(d);
const TRACK='Track only';
const acct=m=>m||TRACK;
let tab='home',page='',filter={q:'',type:'',month:''},reportMonth=today().slice(0,7),shown=50,sheetBack=false;

const icons={home:'<path d="M3 11l9-8 9 8M5 10v10h14V10"/>',list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',add:'<path d="M12 5v14M5 12h14"/>',
 debts:'<path d="M17 3l4 4-4 4M21 7H7M7 21l-4-4 4-4M3 17h14"/>',more:'<path d="M4 6h16M4 12h16M4 18h16"/>'};
const svg=n=>'<svg viewBox="0 0 24 24">'+icons[n]+'</svg>';
function nav(){$('#nav').innerHTML=[['home','Home'],['list','History'],['add',''],['debts','Debts'],['more','More']].map(([k,t])=>
 `<button data-do="tab" data-v="${k}" class="${k==='add'?'add':tab===k?'on':''}" aria-label="${t||'Add'}">${svg(k)}${t}</button>`).join('')}
const row=(mark,title,sub,right,attrs='')=>`<div class="row" ${attrs}>${mark?`<div class="ico">${mark}</div>`:''}<div class="grow"><div class="t">${title}</div><div class="s">${sub}</div></div><div class="a">${right}</div></div>`;
const card=(html,empty)=>`<div class="card">${html||`<div class="empty">${empty}</div>`}</div>`;
const txnRow=t=>t.type==='TRANSFER'?row(icon('arrow-left-right'),esc(t.desc||(same(t.to,'Cash')?'Cash withdrawal':'Transfer')),`${nice(t.date)} · ${esc(t.from)} → ${esc(t.to)}`,fmt(t.amount),`data-do="editTransfer" data-id="${esc(t.id)}"`):row(catIcon(t.category),esc(t.desc||t.category),`${nice(t.date)} · ${esc(t.category)} · ${esc(acct(t.mode))}${t.tags?' · '+esc(t.tags):''}`,
 `<span class="${t.type==='INCOME'?'good':'bad'}">${t.type==='INCOME'?'+':'−'}${fmt(t.amount)}</span>`,`data-do="editTxn" data-id="${esc(t.id)}"`);
const sorted=()=>[...DB.txns,...DB.transfers.map(x=>({...x,type:'TRANSFER',category:'Transfer',mode:x.from+' → '+x.to,tags:'',desc:x.note||''}))].sort((a,b)=>(b.date+b.time+b.id).localeCompare(a.date+a.time+a.id));
const budgetCard=b=>{const s=budgetStatus(b),pct=s.allowed?Math.min(100,s.spent/s.allowed*100):s.spent?100:0;
 return `<div class="row" data-do="budget" data-id="${esc(b.category)}"><div class="ico">${catIcon(b.category)}</div><div class="grow"><div class="t">${esc(b.category)} <span class="${s.state}">· ${{good:'Healthy',warn:'Warning',bad:'Exceeded'}[s.state]}</span></div>
 <div class="bar"><i class="${s.state}" style="width:${pct}%"></i></div><div class="s">${money(s.spent)} of ${money(s.allowed)} allowed so far (${fmt(s.daily)} a day × ${s.days})<br>Safe to spend per day: ${money(s.safe)} · Month limit ${money(b.limit)}</div></div></div>`};

const views={
 home(){const month=today().slice(0,7),m=DB.txns.filter(t=>t.date.startsWith(month)&&!isTransfer(t)),w=wallets(),sv=savingsBalance();
  const open=DB.debts.filter(d=>leftOf(d)>0),owed=sum(open.filter(d=>d.direction==='LENT'),leftOf),owe=sum(open.filter(d=>d.direction!=='LENT'),leftOf);
  return `${DB.config.name?'<p class="greet">Hi, <b>'+esc(DB.config.name)+'</b></p>':''}<div class="card hero"><small>Total money</small><b>${money(totalWallets()+sv)}</b><div class="two"><div><small>Income this month</small><b>${fmt(sum(m.filter(t=>t.type==='INCOME'),t=>t.amount))}</b></div><div><small>Spent this month</small><b>${fmt(sum(m.filter(t=>t.type==='EXPENSE'),t=>t.amount))}</b></div></div></div>
  <h2>Accounts</h2><button data-do="transfer" style="width:100%;margin-bottom:8px">${icon('arrow-left-right')}Withdraw cash / Transfer</button>${card(Object.entries(w).filter(([,v])=>v).map(([k,v])=>row(modeIcon(k),esc(label(k)),'',fmt(v))).join('')+(sv?row(icon('piggy-bank'),'Savings wallet','',fmt(sv)):''),'No money yet. Tap + and add your income.')}
  ${owed||owe?card((owed?row(icon('arrow-down-left'),'Friends owe you','',`<span class="good">${fmt(owed)}</span>`,'data-do="tab" data-v="debts"'):'')+(owe?row(icon('arrow-up-right'),'You owe','',`<span class="bad">${fmt(owe)}</span>`,'data-do="tab" data-v="debts"'):'')):''}
  ${DB.budgets.length?'<h2>Budgets</h2>'+card(DB.budgets.map(budgetCard).join('')):''}
  <h2>Recent</h2>${card(sorted().slice(0,6).map(txnRow).join(''),'No transactions yet.')}`},
 list(){return `<input id="q" placeholder="Search description, category, tags" value="${esc(filter.q)}">
  <div class="btns" style="margin:8px 0"><select id="ftype" style="flex:1"><option value="">All types</option>${['EXPENSE','INCOME','TRANSFER'].map(x=>`<option ${filter.type===x?'selected':''} value="${x}">${x[0]+x.slice(1).toLowerCase()}</option>`).join('')}</select><input id="fmonth" type="month" value="${filter.month}" style="flex:1"></div><div id="results">${results()}</div>`},
 debts(){const list=[...DB.debts].reverse(),line=d=>{const l=leftOf(d);return row(esc((d.person||'?')[0]),esc(d.person),`${d.direction==='LENT'?'Owes you':'You owe'} · ${fmt(d.amount)} on ${nice(d.date)}${d.note?' · '+esc(d.note):''}${d.due&&l?' · due '+nice(d.due):''}`,
   l?`<span class="${d.direction==='LENT'?'good':'bad'}">${fmt(l)}</span>`:'<span class="mute">Settled</span>',`data-do="debt" data-id="${esc(d.id)}"`)};
  return `<div class="btns" style="margin:0 0 4px"><button class="primary" data-do="split">${icon('split')}Split a bill</button><button data-do="newDebt">${icon('plus')}Add debt</button></div>
  <h2>Open</h2>${card(list.filter(d=>leftOf(d)>0).map(line).join(''),'Nobody owes anything.')}<h2>Settled</h2>${card(list.filter(d=>!leftOf(d)).map(line).join(''),'Nothing here yet.')}`},
 more(){const items=[['budgets','Budgets','Daily allowance per category'],['savings','Savings wallet','Move money in and out'],['recurring','Recurring payments','Rent, internet and so on'],['reports','Reports','Month summary, charts, unusual expenses'],['settings','Settings','Accounts, categories, PIN, currency'],['data','Data','Excel sheet, backup, import from the PC']];
  return card(items.map(([k,t,s])=>row(icon({budgets:'target',savings:'piggy-bank',recurring:'repeat',reports:'chart-pie',settings:'settings',data:'database'}[k]),t,s,'›',`data-do="page" data-v="${k}"`)).join(''))},
 budgets(){return `<button class="primary" data-do="budget" style="width:100%;margin-bottom:12px">Add budget</button>${card(DB.budgets.map(budgetCard).join(''),'No budgets yet.')}`},
 savings(){return `<div class="card hero"><small>In savings</small><b>${money(savingsBalance())}</b></div><div class="btns" style="margin:0 0 12px"><button class="primary" data-do="save" data-v="DEPOSIT">Put in</button><button data-do="save" data-v="WITHDRAW">Take out</button></div>
  ${card([...DB.savings].reverse().map(s=>row(icon(s.dir==='WITHDRAW'?'arrow-up-right':'arrow-down-left'),s.dir==='WITHDRAW'?'Taken out':'Put in',`${nice(s.date)} · ${esc(acct(s.mode))}${s.note?' · '+esc(s.note):''}`,fmt(s.amount),`data-do="delSaving" data-id="${esc(s.id)}"`)).join(''),'No savings yet.')}`},
 recurring(){return `<button class="primary" data-do="newRule" style="width:100%;margin-bottom:12px">Add recurring payment</button>${card(DB.rules.map(r=>row(catIcon(r.category),esc(r.title),`Day ${r.day} · ${esc(r.category)} · ${esc(acct(r.mode))} · tap to remove`,fmt(r.amount),`data-do="delRule" data-id="${esc(r.id)}"`)).join(''),'Nothing repeats yet.')}`},
 reports(){const m=DB.txns.filter(t=>t.date.startsWith(reportMonth)&&!isTransfer(t)),exp=m.filter(t=>t.type==='EXPENSE'),inc=sum(m.filter(t=>t.type==='INCOME'),t=>t.amount),out=sum(exp,t=>t.amount);
  const bars=key=>{const g={};exp.forEach(t=>g[t[key]]=(g[t[key]]||0)+t.amount);const a=Object.entries(g).sort((a,b)=>b[1]-a[1]);return card(a.map(([k,v])=>`<div class="row"><div class="grow"><div class="t">${key==='mode'?modeIcon(k):catIcon(k)} ${esc(acct(k))} <span class="mute">${Math.round(v/out*100)}%</span></div><div class="bar"><i style="width:${v/a[0][1]*100}%"></i></div></div><div class="a">${fmt(v)}</div></div>`).join(''),'No spending in this month.')};
  // Same calendar days of the month before, counted from the day tracking started.
  const d=new Date(+reportMonth.slice(0,4),+reportMonth.slice(5)-2,1),prev=d.getFullYear()+'-'+two(d.getMonth()+1),first=DB.txns.map(t=>t.date).sort()[0]||'',upto=reportMonth===today().slice(0,7)?+today().slice(8):31;
  const before=sum(DB.txns.filter(t=>t.type==='EXPENSE'&&!isTransfer(t)&&t.date.startsWith(prev)&&+t.date.slice(8)<=upto),t=>t.amount);
  const compare=first&&first.slice(0,7)<=prev?`${money(before)} in the same days of the month before`:'No earlier month to compare';
  return `<input id="rmonth" type="month" value="${reportMonth}">${card(row('','Income','',`<span class="good">${fmt(inc)}</span>`)+row('','Expenses',compare,`<span class="bad">${fmt(out)}</span>`)+row('','Net','',fmt(inc-out)))}
  <h2>By category</h2>${bars('category')}<h2>By account</h2>${bars('mode')}<h2>Unusual expenses</h2>${card(unusual().map(u=>row(icon('triangle-alert'),esc(u.t.desc||u.t.category),`${nice(u.t.date)} · usually about ${fmt(u.mean)}`,fmt(u.t.amount))).join(''),'Nothing unusual.')}`},
 settings(){const c=DB.config,list=(k,t,a)=>`<h2>${t}</h2><div class="card"><div class="chips">${a.map(x=>`<button data-do="delItem" data-v="${k}" data-id="${esc(x)}">${esc(x)} ✕</button>`).join('')}</div><div class="btns"><button data-do="addItem" data-v="${k}">Add</button></div></div>`;
  return `${list('categories','Categories',c.categories)}${list('modes','Payment modes',c.modes)}${list('keywords','Keywords',c.keywords)}
  <h2>Linked accounts</h2><div class="card">${c.links.map((g,i)=>row(icon('link'),esc(g.join(' = ')),'One shared balance · tap to unlink','✕',`data-do="unlink" data-id="${i}"`)).join('')||'<div class="empty">No links.</div>'}<div class="btns"><button data-do="link">Link two modes</button></div></div>
  <h2>App · version 1.4</h2>${card(row(icon('user'),'Your name',esc(c.name||'Not set'),'›','data-do="setName"')+row(icon('moon'),'Appearance',c.dark?'Dark mode · tap for light':'Light mode · tap for dark','›','data-do="theme"')+row(icon('lock'),'PIN lock',c.mobilePin?'On · tap to change or remove':'Off','›','data-do="setPin"')+row(icon('coins'),'Currency',esc(c.currency),'›','data-do="currency"')+row(icon('trash-2'),'<span class="bad">Clear all transactions</span>','Transactions and savings. Debts stay as notes.','','data-do="clear"'))}`},
 data(){return `<div class="card"><div class="t"><b>Bring data from your PC</b></div><p class="mute">On the PC, zip the <b>data</b> folder and send the zip to this phone. Then choose it here. It replaces what is in the app.</p><div class="btns"><button class="primary" data-do="import">Choose zip or CSV files</button></div></div>
  <div class="card"><div class="t"><b>Excel data sheet</b></div><p class="mute">One file with a tab for transactions, debts, repayments, savings, budgets, recurring payments, settings and balances.</p><div class="btns"><button class="primary" data-do="sheet">Save data sheet</button></div></div>
  <div class="card"><div class="t"><b>Backup, or send to your PC</b></div><p class="mute">Saves a zip with the same CSV files that the desktop program uses.</p><div class="btns"><button class="primary" data-do="export">Save a backup</button></div></div>
  <div class="card mute">The phone and the PC do not sync by themselves. Import replaces data, so keep adding entries on one of them.</div>`}};
function results(){const q=filter.q.toLowerCase();const a=sorted().filter(t=>(!filter.type||t.type===filter.type)&&(!filter.month||t.date.startsWith(filter.month))&&(!q||(t.desc+' '+t.category+' '+t.tags+' '+t.mode+' '+t.id).toLowerCase().includes(q)));
 return `<p class="mute">${a.length} records · income ${fmt(sum(a.filter(t=>t.type==='INCOME'&&!isTransfer(t)),t=>t.amount))} · expense ${fmt(sum(a.filter(t=>t.type==='EXPENSE'&&!isTransfer(t)),t=>t.amount))}</p>`+card(a.slice(0,shown).map(txnRow).join(''),'Nothing found.')+(a.length>shown?'<button data-do="older" style="width:100%">Show more</button>':'')}
function themeButton(){const x=$('#themebtn');x.innerHTML=icon(DB.config.dark?'sun':'moon');x.setAttribute('aria-label',DB.config.dark?'Switch to light mode':'Switch to dark mode')}
function render(){document.body.classList.toggle('dark',!!DB.config.dark);themeButton();const name=page||tab;$('#title').innerHTML=(page?'<button data-do="back" style="margin-right:8px">‹</button>':icon({home:'wallet',list:'list',debts:'hand-coins',more:'settings'}[name]))+({home:'Expense Tracker',list:'History',debts:'Debts',more:'More',budgets:'Budgets',savings:'Savings',recurring:'Recurring',reports:'Reports',settings:'Settings',data:'Data'}[name]);$('#main').innerHTML=views[name]();nav()}

// ---------- sheets, toasts, forms ----------
let toastTimer;
function toast(msg,canUndo){const t=$('#toast');t.querySelector('span').textContent=msg;const b=t.querySelector('button');b.textContent=canUndo?'Undo':'OK';b.onclick=()=>{t.style.display='none';if(canUndo){undo();render();toast('Undone.')}};t.style.display='flex';clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.style.display='none',6000)}
function close(){$('#sheet').classList.remove('open');$('#body').innerHTML=''}
function sheet(title,html,buttons){$('#toast').style.display='none';$('#body').innerHTML=`<h3>${title}</h3>${html}<p class="bad" id="err"></p><div class="btns" id="actions"></div>`;const box=$('#actions');
 [...buttons,['Cancel',close]].forEach(([t,fn,cls])=>{const b=document.createElement('button');b.textContent=t;b.className=cls||'';b.onclick=()=>{try{fn()}catch(e){const x=$('#err');if(x){x.textContent=e.message;x.scrollIntoView()}else toast(e.message)}};box.appendChild(b)});$('#sheet').classList.add('open')}
const ask=(title,text,yes,fn)=>sheet(title,`<p class="mute">${text}</p>`,[[yes,fn,'danger']]);
function done(msg){close();render();toast(msg,!!UNDO)}
const field=(id,t,type='text',value='',extra='')=>`<label for="${id}">${t}</label><input id="${id}" type="${type}" value="${esc(value)}" ${extra}>`;
const amountField=(v='')=>`<label for="amount">Amount (${esc(DB.config.currency)})</label><input id="amount" class="big" type="number" inputmode="decimal" step="0.01" min="0" value="${v}" placeholder="0">`;
const chipIcon=(id,x)=>id==='cat'?catIcon(x):modeIcon(x);
const chips=(id,t,list,sel,more)=>`<label>${t}</label><div class="chips" id="${id}">${list.map(x=>`<button type="button" data-do="chip" class="${same(x,sel)?'on':''}">${chipIcon(id,x)}${esc(x)}</button>`).join('')}${more?'<button type="button" data-do="newChip">+ New</button>':''}</div>`;
const val=id=>$('#'+id).value.trim();
const pickedMode=()=>{const m=picked('mode','an account');return m===TRACK?'':m};
const accounts=()=>[...DB.config.modes,TRACK];
const trackNote=`<p class="mute">"Track only" records it without adding to or taking from any account.</p>`;
const picked=(id,what)=>{const b=$('#'+id+' .on');if(!b)throw new Error('Choose '+what+'.');return b.textContent.trim()};
const amount=(id='amount')=>{const n=Math.round(Number(val(id))*100)/100;if(!(n>0))throw new Error('Type an amount above 0.');return n};
const date=()=>{if(!validDate(val('date')))throw new Error('Choose a date.');return val('date')};
const remember=(db,key,x)=>{if(x&&!db.config[key].some(y=>same(x,y)))db.config[key].push(x)};

function txnForm(old,type){type=old?old.type:type||'EXPENSE';const t=old||{};
 sheet(old?'Edit '+esc(old.id):'New entry',`${old?'':`<div class="btns kinds"><button class="${type==='EXPENSE'?'primary':''}" data-do="kind" data-v="EXPENSE">Expense</button><button class="${type==='INCOME'?'primary':''}" data-do="kind" data-v="INCOME">Income</button><button data-do="transfer">Transfer</button><button data-do="split">Split bill</button></div>`}
 ${amountField(t.amount||'')}${chips('cat','Category',DB.config.categories,t.category,true)}${chips('mode',type==='INCOME'?'Received in':'Paid from',accounts(),old?acct(old.mode):'Cash')}${trackNote}
 ${field('date','Date','date',t.date||today())}${field('desc','Description','text',t.desc||'')}${field('tags','Keywords (optional)','text',t.tags||'',`list="kw"`)}<datalist id="kw">${DB.config.keywords.map(k=>`<option value="${esc(k)}">`).join('')}</datalist>`,
 [['Save',()=>{const n={type,amount:amount(),category:picked('cat','a category'),mode:pickedMode(),date:date(),desc:val('desc'),tags:val('tags')};
   commit(old?'edit':'add',db=>{remember(db,'categories',n.category);if(old)Object.assign(db.txns.find(x=>x.id===old.id),n);else db.txns.push({id:nextId(db.txns,'T'),time:nowTime(),...n})});done('Saved.')},'primary'],
  ...(old?[['Delete',()=>{commit('delete',db=>db.txns=db.txns.filter(x=>x.id!==old.id));done('Deleted '+old.id+'.')},'danger']]:[])])}

function nameForm(first){
 sheet(first?'Welcome to Expense Tracker':'Your name',`${first?'<p class="mute">What should the app call you?</p>':''}${field('myname','Your name','text',DB.config.name,'maxlength="30"')}`,
 [['Save',()=>{const n=val('myname');if(!n&&first)throw new Error('Write your name, or tap Cancel to skip.');commit('name',db=>{db.config.name=n;db.config.askedName=true},false);UNDO=null;done('Saved.')},'primary']])}

function transferForm(old){const t=old||{};
 sheet(old?'Edit transfer':'Withdraw cash / Transfer',`<p class="mute">Moves your own money from one account to another. It is not counted as income or spending.</p>${amountField(t.amount||'')}
 ${chips('from','From',DB.config.modes,t.from||'Bank/Raast')}${chips('to','To',DB.config.modes,t.to||'Cash')}${field('date','Date','date',t.date||today())}${field('desc','Note (optional)','text',t.note||'')}`,
 [['Save',()=>{const n={from:picked('from','where it comes from'),to:picked('to','where it goes'),amount:amount(),date:date(),note:val('desc')};
   if(canon(n.from)===canon(n.to))throw new Error('Those two are the same account.');
   commit('transfer',db=>{if(old)Object.assign(db.transfers.find(x=>x.id===old.id),n);else db.transfers.push({id:nextId(db.transfers,'X'),time:nowTime(),...n})});done('Moved '+fmt(n.amount)+' from '+n.from+' to '+n.to+'.')},'primary'],
  ...(old?[['Delete',()=>{commit('delete transfer',db=>db.transfers=db.transfers.filter(x=>x.id!==old.id));done('Transfer deleted.')},'danger']]:[])])}

function splitForm(){
 const shares=()=>{const total=amount(),names=val('names').split(',').map(x=>x.trim()).filter(Boolean);
  if(!names.length)throw new Error('Write your friends\' names, separated by commas.');
  if(new Set(names.map(x=>x.toLowerCase())).size!==names.length)throw new Error('A name is written twice.');
  const custom=val('custom');let list;
  if(custom){list=custom.split(',').map(x=>Math.round(Number(x)*100)/100);if(list.length!==names.length||list.some(x=>!(x>0)))throw new Error('Write one share for each friend.')}
  else list=names.map(()=>Math.floor(paisa(total)/(names.length+1))/100);
  const mine=(paisa(total)-list.reduce((s,x)=>s+paisa(x),0))/100;if(mine<0||list.some(x=>x<=0))throw new Error('The shares do not fit in the total.');
  return {names,list,mine}};
 sheet('Split a bill',`<p class="mute">You paid for everyone. Only your share counts as spending.</p>${amountField()}${field('names','Friends (not you), separated by commas','text','','placeholder="Ali, Bilal, Sara"')}
 ${field('custom','Their shares (leave empty to split equally)','text','','placeholder="300, 450, 200"')}${chips('cat','Category',DB.config.categories,'Food',true)}${chips('mode','Paid from',accounts(),'Cash')}${trackNote}${field('date','Date','date',today())}${field('desc','What was it?','text','','placeholder="Pizza"')}`,
 [['Save bill',()=>{const {names,list,mine}=shares(),category=picked('cat','a category'),mode=pickedMode(),day=date(),what=val('desc');
  commit('split bill',db=>{if(mine>0)db.txns.push({id:nextId(db.txns,'T'),date:day,time:nowTime(),type:'EXPENSE',category,mode,tags:'',desc:what?what+' (my share)':'My share of a split bill',amount:mine});
   names.forEach((person,i)=>db.debts.push({id:nextId(db.debts,'D'),person,direction:'LENT',amount:list[i],mode,date:day,due:'',note:what?'Split: '+what:'Split bill'}))});
  tab='debts';page='';done('Your share: '+fmt(mine)+'. When friends pay, tap their name.')},'primary']])}

function debtForm(){let dir='LENT';
 sheet('Add debt',`<div class="btns" id="dir"><button class="primary" data-do="dir" data-v="LENT">I lent</button><button data-do="dir" data-v="BORROWED">I borrowed</button></div>${field('person','Person')}${amountField()}${chips('mode','Account (where the money moved)',accounts(),'Cash')}${trackNote}${field('date','Date','date',today())}${field('due','Due date (optional)','date')}${field('note','Note')}`,
 [['Save',()=>{dir=$('#dir .primary').dataset.v;const person=val('person');if(!person)throw new Error('Write the person\'s name.');const m=pickedMode(),a=amount();
  commit('debt',db=>db.debts.push({id:nextId(db.debts,'D'),person,direction:dir,amount:a,mode:m,date:date(),due:val('due'),note:val('note')}));done('Debt saved.')},'primary']])}

function debtView(d){const l=leftOf(d),lent=d.direction==='LENT';
 sheet(esc(d.person),`<p class="mute">${lent?'Owes you':'You owe'} ${money(l)} of ${money(d.amount)}${d.note?' · '+esc(d.note):''}</p>
 ${DB.pays.filter(p=>p.debtId===d.id).map(p=>row('',nice(p.date),esc(p.mode||p.note||TRACK),fmt(p.amount))).join('')}
 ${l?amountField(l)+chips('mode',lent?'Where did you RECEIVE it?':'Paid from',accounts(),'')+trackNote+field('date','Date','date',today()):''}`,
 [...(l?[['Record repayment',()=>{const a=amount();if(paisa(a)>paisa(l))throw new Error('Only '+fmt(l)+' is left.');const m=pickedMode();
   commit('repayment',db=>db.pays.push({id:nextId(db.pays,'P'),debtId:d.id,date:date(),amount:a,mode:m,note:''}));done('Repayment saved.')},'primary'],
  ['Write off',()=>ask('Write off?','The remaining '+fmt(l)+' will be marked as never coming back.','Write off',()=>{commit('write off',db=>db.pays.push({id:nextId(db.pays,'P'),debtId:d.id,date:today(),amount:l,mode:'',note:'Written off'}));done('Written off.')})]]:[]),
  ['Delete',()=>ask('Delete debt?','The debt and its repayments are removed, and balances change back.','Delete',()=>{commit('delete debt',db=>{db.debts=db.debts.filter(x=>x.id!==d.id);db.pays=db.pays.filter(p=>p.debtId!==d.id)});done('Debt deleted.')}),'danger']])}

function budgetForm(b){sheet(b?'Edit budget':'Add budget',`${chips('cat','Category',DB.config.categories,b?b.category:'',true)}${amountField(b?b.limit:'')}`,
 [['Save',()=>{const category=picked('cat','a category'),limit=amount();commit('budget',db=>{remember(db,'categories',category);db.budgets=db.budgets.filter(x=>!same(x.category,category)&&!(b&&x.category===b.category));db.budgets.push({category,limit,threshold:b?b.threshold:0.8})});done('Budget saved.')},'primary'],
  ...(b?[['Remove',()=>{commit('budget',db=>db.budgets=db.budgets.filter(x=>x.category!==b.category));done('Budget removed.')},'danger']]:[])])}
function savingForm(dir){sheet(dir==='DEPOSIT'?'Put into savings':'Take out of savings',`${amountField()}${chips('mode',dir==='DEPOSIT'?'From':'Into',accounts(),'Cash')}${trackNote}${field('note','Note')}`,
 [['Save',()=>{const a=amount(),mode=pickedMode();commit('savings',db=>db.savings.push({id:nextId(db.savings,'S'),date:today(),time:nowTime(),dir,mode,amount:a,note:val('note')}));done('Saved.')},'primary']])}
function ruleForm(){sheet('Recurring payment',`${field('rtitle','Title')}${amountField()}${chips('cat','Category',DB.config.categories,'Bills',true)}${chips('mode','Paid from',accounts(),'Bank/Raast')}${trackNote}${field('day','Day of the month (1-31)','number','1','min="1" max="31"')}`,
 [['Save',()=>{const title=val('rtitle'),day=Number(val('day'));if(!title)throw new Error('Write a title.');if(!(day>=1&&day<=31&&Number.isInteger(day)))throw new Error('Day must be 1 to 31.');
  const month=today().slice(0,7),passed=Math.min(day,daysIn(month))<+today().slice(8),r={title,day,amount:amount(),category:picked('cat','a category'),mode:pickedMode(),last:passed?month:''};
  commit('recurring',db=>db.rules.push({id:'R'+(db.rules.reduce((m,x)=>Math.max(m,+x.id.slice(1)||0),0)+1),...r}));const res=runRecurring();done(res.skipped.length?'Saved. Not enough balance to pay it yet.':'Saved.')},'primary']])}
const prompt2=(title,label,value,fn,extra='',type='text')=>sheet(title,field('v',label,type,value,extra),[['Save',()=>fn(val('v')),'primary']]);
const pinHash=s=>{let h=2166136261;for(const c of 'et:'+s){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return String(h>>>0)};

function saveFile(name,bytes){
 if(window.Android){let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));Android.saveFile(name,btoa(s));return}
 const file=new File([bytes],name);
 if(navigator.canShare&&navigator.canShare({files:[file]})){navigator.share({files:[file]}).catch(e=>{if(e.name!=='AbortError')toast('Could not save the file.')});return}
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([bytes]));a.download=name;a.click()}
$('#file').onchange=async e=>{const chosen=[...e.target.files];e.target.value='';if(!chosen.length)return;
 try{let files={};for(const f of chosen){if(/\.zip$/i.test(f.name))Object.assign(files,await readZip(await f.arrayBuffer()));else files[f.name.toLowerCase().replace(/ *\(\d+\)/,'')]=await f.text()}
  const names=Object.keys(files).filter(n=>FILES[n]);if(!names.length)throw new Error('No Expense Tracker data files were found.');
  ask('Replace app data?','These files replace what is in the app: '+esc(names.join(', '))+'.','Import',()=>{const c=importFiles(files);tab='home';page='';done('Imported '+(c['transactions.csv']??0)+' transactions.')})}
 catch(err){toast(err.message)}};

const actions={
 tab(v){if(v==='add')return txnForm();tab=v;page='';render();scrollTo(0,0)},page(v){page=v;render();scrollTo(0,0)},back(){page='';render()},
 older(){shown+=50;$('#results').innerHTML=results()},
 chip(v,id,el){[...el.parentNode.children].forEach(c=>c.classList.remove('on'));el.classList.add('on')},
 newChip(v,id,el){const name=(window.prompt?window.prompt('New category name'):'')||'';if(!name.trim())return;const b=el.cloneNode();b.dataset.do='chip';b.innerHTML=catIcon(name)+esc(name.trim());el.parentNode.insertBefore(b,el);actions.chip(v,id,b)},
 kind(v){txnForm(null,v)},transfer(){transferForm()},editTransfer(v,id){transferForm(DB.transfers.find(x=>x.id===id))},split(){splitForm()},newDebt(){debtForm()},dir(v,id,el){[...el.parentNode.children].forEach(c=>c.classList.remove('primary'));el.classList.add('primary')},
 editTxn(v,id){txnForm(DB.txns.find(t=>t.id===id))},debt(v,id){debtView(DB.debts.find(d=>d.id===id))},budget(v,id){budgetForm(DB.budgets.find(b=>b.category===id))},
 save(v){savingForm(v)},newRule(){ruleForm()},
 delSaving(v,id){ask('Delete this savings move?','Balances change back.','Delete',()=>{commit('savings',db=>db.savings=db.savings.filter(s=>s.id!==id));done('Deleted.')})},
 delRule(v,id){ask('Remove recurring payment?','Payments already added stay.','Remove',()=>{commit('recurring',db=>db.rules=db.rules.filter(r=>r.id!==id));done('Removed.')})},
 addItem(v){prompt2('Add to '+v,'Name','',name=>{if(!name)throw new Error('Write a name.');if(same(name,'savings')||same(name,TRACK))throw new Error('"Savings" is reserved.');commit('list',db=>remember(db,v,name));done('Added.')})},
 delItem(v,id){ask('Remove "'+esc(id)+'"?','It is only removed from the list.','Remove',()=>{
  if(v==='modes'&&([...DB.txns,...DB.debts,...DB.pays,...DB.savings,...DB.rules].some(x=>same(x.mode||'',id))||DB.config.links.some(g=>g.some(x=>same(x,id)))||DB.transfers.some(x=>same(x.from,id)||same(x.to,id))))throw new Error('This mode is used or linked, so it cannot be removed.');
  commit('list',db=>db.config[v]=db.config[v].filter(x=>x!==id));done('Removed.')})},
 link(){sheet('Link two modes',`<p class="mute">For example a bank account and its debit card.</p>${chips('a','First',DB.config.modes,'')}${chips('b','Second',DB.config.modes,'')}`,[['Link',()=>{const a=picked('a','the first mode'),b=picked('b','the second mode');if(a===b)throw new Error('Pick two different modes.');
  commit('link',db=>{const hit=g=>g.some(x=>same(x,a)||same(x,b)),merged=[a,b];db.config.links.filter(hit).forEach(g=>g.forEach(x=>{if(!merged.some(y=>same(x,y)))merged.push(x)}));db.config.links=[...db.config.links.filter(g=>!hit(g)),merged]});done('Linked.')},'primary']])},
 unlink(v,i){ask('Remove this link?','Each mode gets its own balance again.','Unlink',()=>{commit('unlink',db=>db.config.links.splice(+i,1));done('Unlinked.')})},
 theme(){const keep=UNDO;commit('theme',db=>db.config.dark=!db.config.dark,false);UNDO=keep&&{what:keep.what,data:{...keep.data,config:{...keep.data.config,dark:DB.config.dark}}};render()},
 currency(){prompt2('Currency','Short name',DB.config.currency,x=>{if(!x)throw new Error('Write a currency.');commit('currency',db=>db.config.currency=x);done('Saved.')})},
 setName(){nameForm()},
 setPin(){prompt2('PIN lock','New PIN, 4 to 8 digits (empty removes it)','',x=>{if(x&&!/^\d{4,8}$/.test(x))throw new Error('Use 4 to 8 digits.');commit('PIN',db=>db.config.mobilePin=x?pinHash(x):'');UNDO=null;done(x?'PIN set.':'PIN removed.')},'inputmode="numeric"','password')},
 clear(){ask('Clear all transactions?','All transactions, transfers and savings are removed. Debts stay as notes.','Clear all',()=>{commit('clear all',db=>{db.txns=[];db.transfers=[];db.savings=[];db.debts.forEach(d=>d.mode='');db.pays.forEach(p=>p.mode='')},false);done('Cleared.')})},
 import(){$('#file').click()},
 sheet(){saveFile('ExpenseTracker-data-'+today()+'.xlsx',makeXlsx());if(!window.Android)toast('Data sheet saved.')},
 export(){saveFile('ExpenseTracker-backup-'+today()+'.zip',makeZip(exportFiles()));if(!window.Android)toast('Backup saved.')}};
document.addEventListener('click',e=>{const el=e.target.closest('[data-do]');if(!el)return;try{actions[el.dataset.do](el.dataset.v,el.dataset.id,el)}catch(err){toast(err.message)}});
document.addEventListener('input',e=>{const id=e.target.id;if(id==='q'){filter.q=e.target.value;$('#results').innerHTML=results()}});
document.addEventListener('change',e=>{const id=e.target.id;if(id==='ftype'){filter.type=e.target.value;$('#results').innerHTML=results()}if(id==='fmonth'){filter.month=e.target.value;$('#results').innerHTML=results()}if(id==='rmonth'&&e.target.value){reportMonth=e.target.value;render()}});
// The Android back button: close the sheet, then go back a screen, then leave the app.
window.appBack=()=>{if($('#lock').style.display==='flex')return false;if($('#sheet').classList.contains('open')){close();return true}if(page){page='';render();return true}if(tab!=='home'){tab='home';render();return true}return false};
function start(){const r=runRecurring();render();if(!DB.config.name&&!DB.config.askedName&&!loadError){nameForm(true);commit('welcome',db=>db.config.askedName=true,false);UNDO=null}if(loadError)toast(loadError);else if(r.done.length)toast('Added: '+r.done.join(', '))}
load();
let typed='',afterUnlock=null;
const drawDots=()=>$('#dots').innerHTML=[...Array(Math.max(4,typed.length))].map((_,i)=>`<i class="${i<typed.length?'on':''}"></i>`).join('');
function lock(then){afterUnlock=then;typed='';drawDots();$('#pinmsg').textContent='';$('#locklogo').innerHTML=icon('wallet');$('#hello').textContent=DB.config.name?'Welcome back, '+DB.config.name:'Enter your PIN';$('#lock').style.display='flex'}
function unlockIfRight(){if(pinHash(typed)!==DB.config.mobilePin)return false;$('#lock').style.display='none';if(afterUnlock)afterUnlock();return true}
$('#pad').addEventListener('click',e=>{const k=e.target.dataset.key;if(!k)return;$('#pinmsg').textContent='';
 if(k==='del')typed=typed.slice(0,-1);
 else if(k==='ok'){if(unlockIfRight())return;$('#pinmsg').textContent='Wrong PIN, try again.';typed='';const d=$('#dots');d.classList.remove('shake');void d.offsetWidth;d.classList.add('shake')}
 else if(typed.length<8){typed+=k;drawDots();if(typed.length>=4)unlockIfRight();return}
 drawDots()});
// Lock again after a minute away; a new day or month may also have started meanwhile.
let hiddenAt=0;
document.addEventListener('visibilitychange',()=>{if(document.hidden){hiddenAt=Date.now();return}if(!hiddenAt||Date.now()-hiddenAt<60000||$('#lock').style.display==='flex')return;close();if(DB.config.mobilePin)lock(start);else start()});
document.body.classList.toggle('dark',!!DB.config.dark);
if(DB.config.mobilePin)lock(start);else start();
