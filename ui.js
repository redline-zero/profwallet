window.addEventListener('error',function(e){var a=document.getElementById('app');if(a&&e.error){a.innerHTML='';var d=document.createElement('pre');d.style.cssText='color:#ff9d9d;padding:24px;white-space:pre-wrap';d.textContent='Ошибка интерфейса: '+(e.error.message||e.message);a.appendChild(d)}});
const $=s=>document.querySelector(s), api=()=>window.API;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const SYM=['LBC','BTC','ETH','BNB','TRX','TON','NOT','SOL'];
const NAMES={LBC:'LimbaCoin',BTC:'Bitcoin',ETH:'Ethereum',BNB:'BNB Chain',TRX:'TRON',TON:'Toncoin',NOT:'Notcoin',SOL:'Solana'};
const COL={LBC:'#45aeff',BTC:'#f7931a',ETH:'#627eea',BNB:'#f3ba2f',TRX:'#ff3b4a',TON:'#0098ea',NOT:'#2b2f38',SOL:'#9945ff'};
const GL={LBC:'L',BTC:'₿',ETH:'Ξ',BNB:'B',TRX:'T',TON:'◆',NOT:'N',SOL:'S'};
const FS={USD:'$',EUR:'€',RUB:'₽'};
const RX={LBC:/^LBC1[0-9a-f]{34}$/};
let S={fiat:'USD',theme:'classic',node:'',bal:{},px:{},addr:{},wallets:[],tab:'wallet',busy:false};
document.body.dataset.t=S.theme;

const icon=(s,z=42)=>`<svg width="${z}" height="${z}" viewBox="0 0 40 40"><circle cx="20" cy="20" r="20" fill="${COL[s]}"/><circle cx="20" cy="20" r="19" fill="none" stroke="#fff" stroke-opacity=".18" stroke-width="2"/><text x="20" y="26.5" text-anchor="middle" font-size="19" font-weight="800" fill="#fff" font-family="Plus Jakarta Sans,Segoe UI,sans-serif">${GL[s]}</text></svg>`;
const logo=()=>`<svg viewBox="0 0 64 64" class="logo"><defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7cc8ff"/><stop offset="1" stop-color="#2b86d9"/></linearGradient></defs><rect width="64" height="64" rx="18" fill="url(#lg)"/><path d="M22 47V17h13a9 9 0 0 1 0 18H22" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const n=(v,d=6)=>v==null?'—':Number(v).toLocaleString('ru-RU',{maximumFractionDigits:d});
const px=s=>(S.px[s]||{})[S.fiat.toLowerCase()]||0;
const fv=s=>(S.bal[s]||0)*px(s);
const money=v=>FS[S.fiat]+' '+Number(v).toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2});
function toast(t,err){const e=$('#toast');e.textContent=t;e.className='on'+(err?' err':'');clearTimeout(toast.t);toast.t=setTimeout(()=>e.className='',2600)}
function copy(t){const a=document.createElement('textarea');a.value=t;a.style.cssText='position:fixed;opacity:0';document.body.appendChild(a);a.select();try{document.execCommand('copy');toast('Скопировано')}catch(e){toast('Не удалось скопировать',1)}a.remove()}
function closeM(){const m=$('#modal');if(m)m.remove()}
function modal(title,body,foot=''){closeM();const m=document.createElement('div');m.className='ov';m.id='modal';
 m.innerHTML=`<div class="md"><div class="mh"><h3>${title}</h3><button class="x" aria-label="Закрыть" onclick="closeM()">✕</button></div><div class="mb">${body}</div><div class="mf">${foot}<button class="btn ghost" onclick="closeM()">Закрыть</button></div></div>`;
 m.onclick=e=>{if(e.target===m)closeM()};document.body.appendChild(m);const i=m.querySelector('input,textarea');if(i)i.focus()}
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeM()});

/* ---------- Вход / регистрация ---------- */
const screen=h=>$('#app').innerHTML=`<div class="center"><div class="card auth">${h}</div></div>`;
let O={};
async function boot(){try{const p=await api().prefs();S.node=p.node||'';if(p.fiat)S.fiat=p.fiat;if(p.theme){S.theme=p.theme;document.body.dataset.t=p.theme}}catch(e){}const st=await api().state();if(!st.exists)welcome();else if(!st.unlocked)unlock();else main()}
function welcome(){screen(`${logo()}<h1>ProfWallet</h1><p class="mut">Один кошелёк для LimbaCoin и ещё семи активов. Ключи хранятся только на этом компьютере в зашифрованном виде.</p>
 <button class="btn pri" onclick="startCreate()">Создать новый кошелёк</button><button class="btn" onclick="importScreen()">У меня есть сид-фраза или ключ</button>`)}
async function startCreate(){O={phrase:await api().new_mnemonic()};
 screen(`<h1>Возьмите ручку и бумагу</h1><div class="warn">Сид-фраза — единственный способ вернуть доступ к деньгам. Не фотографируйте её, не сохраняйте в заметках и никому не показывайте.</div><button class="btn pri" onclick="showWords()">Я готов записать</button><button class="btn ghost" onclick="welcome()">Назад</button>`)}
function showWords(){screen(`<h2>Ваша сид-фраза</h2><div class="words">${O.phrase.split(' ').map((w,i)=>`<div><i>${i+1}</i>${w}</div>`).join('')}</div><button class="btn pri" onclick="quiz()">Я записал, продолжить</button>`)}
function quiz(){const w=O.phrase.split(' ');O.idx=[...Array(12).keys()].sort(()=>Math.random()-.5).slice(0,3).sort((a,b)=>a-b);O.ans={};
 const q=O.idx.map(i=>{const oth=[...new Set(w.filter(x=>x!==w[i]))].sort(()=>Math.random()-.5).slice(0,3);const o=[w[i],...oth].sort(()=>Math.random()-.5);
 return `<div class="q"><b>Какое слово под номером ${i+1}?</b><div class="opts">${o.map(x=>`<button class="chip" onclick="pick(${i},'${x}',this)">${x}</button>`).join('')}</div></div>`}).join('');
 screen(`<h2>Проверка записи</h2><p class="mut">Выберите правильные слова из вашей фразы.</p>${q}<button id="qn" class="btn pri" disabled onclick="quizDone()">Продолжить</button>`)}
function pick(i,x,b){O.ans[i]=x;b.parentNode.querySelectorAll('.chip').forEach(c=>c.classList.remove('sel'));b.classList.add('sel');$('#qn').disabled=Object.keys(O.ans).length<3}
function quizDone(){const w=O.phrase.split(' ');if(O.idx.every(i=>O.ans[i]===w[i]))passScreen(O.phrase);else{toast('Есть ошибки, попробуйте ещё раз',1);quiz()}}
function importScreen(){screen(`<h2>Импорт кошелька</h2><textarea id="sec" rows="3" placeholder="12 слов сид-фразы или 64-символьный HEX-ключ"></textarea><button class="btn pri" onclick="passScreen($('#sec').value)">Продолжить</button><button class="btn ghost" onclick="welcome()">Назад</button>`)}
function passScreen(sec){O.sec=sec;screen(`<h2>Мастер-пароль</h2><p class="mut">Он шифрует сейф на этом компьютере. Восстановить его нельзя.</p><input id="p1" type="password" placeholder="Пароль (минимум 8 символов)"><input id="p2" type="password" placeholder="Повторите пароль"><button class="btn pri" onclick="finish()">Создать кошелёк</button>`)}
async function finish(){const a=$('#p1').value;if(a!==$('#p2').value)return toast('Пароли не совпадают',1);
 const r=await api().create_vault(a,O.sec,'Кошелёк 1');if(!r.ok)return toast(r.error,1);O={};main()}
function unlock(){screen(`${logo()}<h1>С возвращением</h1><input id="pw" type="password" placeholder="Мастер-пароль" onkeydown="if(event.key==='Enter')doUnlock()"><button class="btn pri" onclick="doUnlock()">Разблокировать</button>`);$('#pw').focus()}
async function doUnlock(){const r=await api().unlock($('#pw').value);if(!r.ok){toast(r.error,1);$('#pw').select()}else main()}

/* ---------- Основной экран ---------- */
async function main(){S.wallets=await api().wallets();S.addr=await api().assets();S.bal={};S.px={};shell();view();refresh()}
async function refresh(){if(S.busy)return;S.busy=true;view();try{const r=await api().refresh();S.bal=r.balances;S.px=r.prices}catch(e){toast('Ошибка сети',1)}S.busy=false;view()}
function shell(){
 const tabs=[['wallet','◉','Кошелёк'],['hist','↕','История'],['dev','⌘','Dev'],['set','⚙','Ещё']];
 $('#app').innerHTML=`<div class="shell"><main class="main"><div class="wrap" id="v"></div></main><nav class="tabs">${tabs.map(t=>`<button class="nav" data-t="${t[0]}" onclick="S.tab='${t[0]}';view()"><span>${t[1]}</span>${t[2]}</button>`).join('')}</nav></div>`}
async function sw(i){await api().switch(i);main()}
function view(){document.querySelectorAll('.nav[data-t]').forEach(b=>b.classList.toggle('on',b.dataset.t===S.tab));const v=$('#v');if(!v)return;
 ({wallet:vWallet,hist:vHist,dev:vDev,set:vSet})[S.tab](v)}
function vWallet(v){const tot=SYM.reduce((a,s)=>a+fv(s),0),w=S.wallets.find(x=>x.active);
 v.innerHTML=`<div class="top"><div><select class="wsel" onchange="sw(this.value)">${S.wallets.map((x,i)=>`<option value="${i}" ${x.active?'selected':''}>${esc(x.name)}${x.kind==='watch'?' (просмотр)':''}</option>`).join('')}</select><span class="mut">${w.kind==='watch'?'Режим просмотра':w.kind==='key'?'Импорт по ключу':'Сид-фраза BIP-39'}</span></div>
 <div class="seg">${Object.keys(FS).map(f=>`<button class="${f===S.fiat?'on':''}" onclick="S.fiat='${f}';api().set_pref('fiat','${f}');view()">${f==='USD'?'$ USD':f==='EUR'?'€ EUR':'₽ RUB'}</button>`).join('')}</div></div>
 <div class="hero"><div class="lbl">Общий баланс</div><div class="tot">${money(tot)}</div><div class="acts">
 <button class="act" onclick="sendM()"><b>↑</b>Отправить</button><button class="act" onclick="recvM('LBC')"><b>↓</b>Получить</button><button class="act" onclick="refresh()"><b class="${S.busy?'spin':''}">↻</b>Обновить</button></div></div>
 <div class="list">${SYM.map(s=>{const a=S.addr[s];return `<div class="row">${icon(s)}<div class="nm"><b>${NAMES[s]}</b><div class="ad">${a?esc(a):'Адрес не получен (см. консоль)'}</div></div>
 <div class="r"><b>${S.busy&&S.bal[s]===undefined?'…':n(S.bal[s])} ${s}</b><small>${S.bal[s]==null?'':money(fv(s))}</small></div></div>`}).join('')}</div>`}

/* ---------- Отправка / получение ---------- */
const PH={LBC:'LBC1…',BTC:'1… / 3… / bc1…',ETH:'0x…',BNB:'0x…',TRX:'T…',TON:'UQ… / EQ…',NOT:'UQ… / EQ… (адрес TON)',SOL:'адрес Solana'};
function sendM(s='LBC'){modal('Отправить',`<label>Актив</label><select id="sa" onchange="sendM(this.value)">${SYM.map(x=>`<option ${x===s?'selected':''}>${x}</option>`).join('')}</select>
 <label>Адрес получателя</label><input id="sto" placeholder="${PH[s]}"><label>Сумма (доступно ${n(S.bal[s])} ${s})</label><input id="sam" type="number" min="0" step="any" placeholder="0.0">
 <div class="warn">Отправляйте только в той же сети: ${s==='NOT'?'NOT живёт в сети TON':NAMES[s]}. Ошибочный адрес или сеть — деньги не вернуть.</div>`,`<button id="sn" class="btn pri" onclick="doPrep()">Далее</button>`)}
async function doPrep(){const s=$('#sa').value,to=$('#sto').value.trim(),am=$('#sam').value;if(!to)return toast('Введите адрес',1);if(!(parseFloat(am)>0))return toast('Введите сумму',1);
 const b=$('#sn');b.disabled=true;b.textContent='Проверка…';const r=await api().prepare(s,to,am);
 if(!r.ok){b.disabled=false;b.textContent='Далее';return toast(r.error,1)}
 modal('Подтверждение',`<div class="sec" style="margin:0 0 12px"><div class="mut">Вы отправляете</div><h2>${esc(am)} ${s}</h2><div class="mut" style="margin-top:10px">Получатель</div><div class="addr" style="text-align:left">${esc(to)}</div><div class="mut">Комиссия сети: <b style="color:var(--tx)">${esc(r.fee)}</b></div></div>
 <div class="warn" style="margin-bottom:12px">Транзакции в блокчейне необратимы. Сверьте адрес целиком.</div><label>Мастер-пароль</label><input id="sp" type="password" onkeydown="if(event.key==='Enter')doConfirm()">`,`<button id="sc" class="btn pri" onclick="doConfirm()">Подтвердить и отправить</button>`)}
async function doConfirm(){const b=$('#sc');b.disabled=true;b.textContent='Отправка…';const r=await api().confirm_send($('#sp').value);
 if(!r.ok){b.disabled=false;b.textContent='Подтвердить и отправить';return toast(r.error,1)}
 modal('Отправлено',`<p class="mut" style="margin-bottom:10px">Транзакция передана в сеть. Подтверждение может занять от нескольких секунд до минут.</p><div class="addr" id="th">${esc(r.hash)}</div><button class="btn pri" style="width:100%" onclick="copy($('#th').textContent)">Копировать хэш</button>`);setTimeout(refresh,8000)}
function recvM(s){const a=S.addr[s];modal('Получить '+s,`<div class="seg" style="flex-wrap:wrap;margin-bottom:14px">${SYM.map(x=>`<button class="${x===s?'on':''}" onclick="recvM('${x}')">${x}</button>`).join('')}</div>
 ${a?`<div class="qr" id="qr"></div><div class="addr">${esc(a)}</div><button class="btn pri" style="width:100%" onclick="copy('${a}')">Копировать адрес</button>`:'<div class="empty">Для этого актива адрес недоступен</div>'}`);
 if(a&&window.qrcode){const q=qrcode(0,'M');q.addData(a);q.make();$('#qr').innerHTML=q.createSvgTag(5,0)}}

/* ---------- История ---------- */
async function vHist(v){v.innerHTML=`<div class="top"><h2>История LBC</h2></div><div class="list" id="hl"><div class="empty">Загрузка…</div></div>`;
 const r=await api().history();const l=$('#hl');if(!l)return;if(!r.ok)return l.innerHTML=`<div class="empty">Узел недоступен. Запустите limbo_node.py<br><small>${esc(r.error)}</small></div>`;
 const me=S.addr.LBC;l.innerHTML=r.items.length?r.items.map(t=>{const out=t.from===me&&t.type==='TRANSFER';return `<div class="row"><div class="${out?'out':'in'}" style="font-size:22px;width:42px;text-align:center">${out?'↑':'↓'}</div><div class="nm"><b>${t.type}</b><div class="ad">${new Date(t.time*1000).toLocaleString('ru-RU')} · блок ${t.block} · ${t.hash.slice(0,16)}…</div></div><div class="r"><b class="${out?'out':'in'}">${out?'−':'+'}${n(t.amount,8)} LBC</b></div></div>`}).join(''):`<div class="empty">Операций пока нет</div>`}

/* ---------- Dev и контракты ---------- */
async function vDev(v){v.innerHTML=`<div class="top"><h2>Dev и контракты</h2></div><div id="dv"><div class="empty">Загрузка…</div></div>`;
 const r=await api().node_info();const d=$('#dv');if(!d)return;if(!r.ok)return d.innerHTML=`<div class="empty">Узел недоступен. Запустите limbo_node.py<br><small>${esc(r.error)}</small></div>`;
 const i=r.info,c=Object.entries(r.contracts);
 d.innerHTML=`<div class="sec"><h3>Сеть ${esc(i.chain_id)}</h3><div class="mut">Блоков: ${i.blocks} · Контрактов: ${i.contracts} · Эмиссия: ${n(i.supply,0)} LBC</div><div class="ad" style="margin-top:6px">DEV: ${esc(i.dev_address)}</div></div>
 <div class="sec"><h3>Выпуск LBC · mint()</h3><p class="mut" style="margin-bottom:10px">Только владелец DEV_ADDRESS. Остальные получают SmartContract Revert.</p><input id="ma" type="number" min="0" step="any" placeholder="Количество LBC"><button class="btn pri" onclick="doMint()">Выпустить</button></div>
 <div class="sec"><h3>Деплой контракта</h3><input id="cn" placeholder="Название"><textarea id="cc" rows="4" placeholder="Код или описание контракта"></textarea><button class="btn pri" onclick="doDeploy()">Задеплоить</button></div>
 <div class="sec"><h3>Контракты</h3>${c.length?c.map(([a,x])=>`<div class="row" style="margin-bottom:8px"><div class="nm"><b>${esc(x.name)}</b><div class="ad">${a}</div></div><button class="btn" onclick="copy('${a}')">Копировать</button></div>`).join(''):'<div class="empty">Пока нет</div>'}</div>`}
async function doMint(){const a=parseFloat($('#ma').value);if(!(a>0))return toast('Введите количество',1);const r=await api().dev_mint($('#ma').value);r.ok?(toast('Выпущено '+n(a,8)+' LBC'),refresh(),vDev($('#v'))):toast(r.error,1)}
async function doDeploy(){const r=await api().dev_deploy($('#cn').value,$('#cc').value);r.ok?(toast('Контракт '+r.to.slice(0,12)+'…'),vDev($('#v'))):toast(r.error,1)}

async function saveNode(){S.node=$('#nu').value.trim();await api().set_pref('node',S.node);toast('Сохранено')}
/* ---------- Настройки / кошельки ---------- */
function vSet(v){v.innerHTML=`<div class="top"><h2>Ещё</h2></div>
 <div class="sec"><h3>Кошельки</h3><div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn" onclick="addWallet()">+ Добавить кошелёк</button><button class="btn" onclick="api().lock().then(()=>boot())">Заблокировать</button></div></div>
 <div class="sec"><h3>Узел Limbo</h3><p class="mut" style="margin-bottom:10px">Адрес узла на компьютере в той же Wi-Fi сети, например http://192.168.0.15:8545</p><input id="nu" value="${esc(S.node||'')}" placeholder="http://192.168.0.15:8545" autocapitalize="off" autocorrect="off"><button class="btn" onclick="saveNode()">Сохранить</button></div>
 <div class="sec"><h3>Тема оформления</h3><div class="themes">${[['classic','Tonkeeper Classic'],['midnight','Midnight Blue'],['crimson','Crimson Dark']].map(t=>`<button class="btn ${S.theme===t[0]?'on':''}" onclick="S.theme='${t[0]}';api().set_pref('theme','${t[0]}');document.body.dataset.t='${t[0]}';vSet($('#v'))">${t[1]}</button>`).join('')}</div></div>
 <div class="sec"><h3>Резервная копия</h3><p class="mut" style="margin-bottom:12px">Показать сид-фразу или приватный ключ активного кошелька.</p><button class="btn" onclick="askPw('reveal')">Показать секрет</button></div>
 <div class="sec"><h3>Удаление</h3><p class="mut" style="margin-bottom:12px">Удалит активный кошелёк из сейфа. Без сид-фразы вернуть его нельзя.</p><button class="btn dan" onclick="askPw('remove')">Удалить кошелёк</button></div>`}
function askPw(k){modal(k==='reveal'?'Показать секрет':'Удалить кошелёк',`<label>Мастер-пароль</label><input id="ap" type="password" onkeydown="if(event.key==='Enter')doPw('${k}')">`,`<button class="btn ${k==='remove'?'dan':'pri'}" onclick="doPw('${k}')">Подтвердить</button>`)}
async function doPw(k){const p=$('#ap').value;
 if(k==='remove'){const r=await api().remove_wallet(p);if(!r.ok)return toast(r.error,1);closeM();main();return}
 const r=await api().reveal(p);if(!r.ok)return toast(r.error,1);
 modal(r.kind==='seed'?'Сид-фраза':r.kind==='key'?'Приватный ключ':'Адрес',`<div class="warn" style="margin-bottom:12px">Никому не показывайте это.</div><div class="addr" id="sx">${esc(r.secret)}</div><button class="btn pri" style="width:100%" onclick="copy($('#sx').textContent)">Копировать</button>`)}
let AW={};
async function addWallet(){AW={mode:'new',phrase:await api().new_mnemonic()};awr()}
function awr(){const m=AW.mode;modal('Добавить кошелёк',`<div class="seg" style="margin-bottom:14px">${[['new','Новый'],['import','Импорт'],['watch','Просмотр']].map(t=>`<button class="${m===t[0]?'on':''}" onclick="AW.mode='${t[0]}';awr()">${t[1]}</button>`).join('')}</div>
 <label>Название</label><input id="awn" placeholder="Например, Основной">
 ${m==='new'?`<div class="words" style="margin-bottom:12px">${AW.phrase.split(' ').map((w,i)=>`<div><i>${i+1}</i>${w}</div>`).join('')}</div><label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="awc" style="width:auto;margin:0">Я записал фразу на бумагу</label>`
 :m==='import'?`<label>Сид-фраза или HEX-ключ</label><textarea id="awv" rows="3"></textarea>`:`<label>Адрес (только просмотр, без права отправки)</label><input id="awv" placeholder="LBC1… / 0x… / T… / UQ…">`}`,
 `<button class="btn pri" onclick="awSubmit()">Добавить</button>`)}
async function awSubmit(){const m=AW.mode;if(m==='new'&&!$('#awc').checked)return toast('Сначала запишите фразу',1);
 const r=await api().add_wallet(m,m==='new'?AW.phrase:$('#awv').value,$('#awn').value.trim());if(!r.ok)return toast(r.error,1);closeM();main()}

/* ---------- Фон: тонкая анимированная паутина ---------- */
(function(){const c=$('#bg'),x=c.getContext('2d'),C=['#45aeff','#ffffff','#ff5c5c'];let W,Hh,P=[];
 const rs=()=>{W=c.width=innerWidth;Hh=c.height=innerHeight;P=Array.from({length:Math.min(70,Math.floor(W*Hh/22000))},()=>({x:Math.random()*W,y:Math.random()*Hh,vx:(Math.random()-.5)*.25,vy:(Math.random()-.5)*.25,c:C[Math.random()*3|0]}))};
 addEventListener('resize',rs);rs();if(matchMedia('(prefers-reduced-motion:reduce)').matches)return;
 (function f(){x.clearRect(0,0,W,Hh);for(const p of P){p.x+=p.vx;p.y+=p.vy;if(p.x<0||p.x>W)p.vx*=-1;if(p.y<0||p.y>Hh)p.vy*=-1}
 for(let i=0;i<P.length;i++)for(let j=i+1;j<P.length;j++){const a=P[i],b=P[j],d=Math.hypot(a.x-b.x,a.y-b.y);if(d<150){x.globalAlpha=(1-d/150)*.16;x.strokeStyle=a.c;x.lineWidth=.7;x.beginPath();x.moveTo(a.x,a.y);x.lineTo(b.x,b.y);x.stroke()}}
 x.globalAlpha=.5;for(const p of P){x.fillStyle=p.c;x.beginPath();x.arc(p.x,p.y,1.4,0,7);x.fill()}requestAnimationFrame(f)})()})();
function fail(e){$('#app').innerHTML=`<div class="center"><div class="card auth"><h2>Ошибка запуска</h2><div class="addr">${esc((e&&e.message)||e)}</div><button class="btn pri" onclick="location.reload()">Перезагрузить</button></div></div>`}
addEventListener('error',e=>{if(e.error)fail(e.error)});addEventListener('unhandledrejection',e=>fail(e.reason));
boot().catch(fail);
let hiddenAt=0;document.addEventListener('visibilitychange',async()=>{if(document.hidden)hiddenAt=Date.now();else if(hiddenAt&&Date.now()-hiddenAt>60000&&(await api().state()).unlocked){await api().lock();closeM();boot()}});
