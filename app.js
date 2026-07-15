
(() => {
  'use strict';

  const app = document.getElementById('app');
  const state = {
    pin:'',
    pinError:'',
    user:null,
    config:null,
    page:'dashboard',
    flow:null,
    selectedDate:null,
    day:null,
    loading:false,
    sidebar:false
  };

  const pages = {
    dashboard:['📊','Сьогодні'],
    reconcile:['🌙','Звірка зміни'],
    archive:['📅','Архів'],
    bartenders:['👤','Бармени'],
    items:['📦','Товари'],
    settings:['⚙️','Налаштування']
  };

  function esc(value){
    return String(value ?? '').replace(/[&<>"']/g,c=>({
      '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
    })[c]);
  }
  function pad(n){return String(n).padStart(2,'0')}
  function today(){
    const d=new Date();
    return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
  }
  function human(ds){
    const d=new Date(ds+'T00:00:00');
    const m=['січня','лютого','березня','квітня','травня','червня','липня','серпня','жовтня','листопада','грудня'];
    return `${d.getDate()} ${m[d.getMonth()]} ${d.getFullYear()}`;
  }
  function tm(iso){
    if(!iso)return'';
    const d=new Date(iso);
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  function previousDate(ds){
    const d=new Date(ds+'T00:00:00');
    d.setDate(d.getDate()-1);
    return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
  }

  async function bootstrap(){
    try{
      state.config=await API.config();
    }catch(error){
      state.config={adminPin:'9999',users:[{id:'demo1',name:'Демо бармен',pin:'1111'}]};
    }
    render();
  }

  function render(){
    if(!state.user) renderPin();
    else if(state.user.role==='bartender') renderBartender();
    else renderAdmin();
  }

  function renderPin(){
    let dots='';
    for(let i=0;i<4;i++)dots+=`<div class="dot ${i<state.pin.length?'fill':''}"></div>`;
    app.innerHTML=`
      <div class="pin-screen">
        <div class="pin-card">
          <div class="logo">🍒</div>
          <h1>Бочка Стрийська</h1>
          <div class="muted">Облік товару</div>
          <div class="dots">${dots}</div>
          <div class="pin-error">${esc(state.pinError)}</div>
          <div class="keypad">
            ${[1,2,3,4,5,6,7,8,9].map(n=>`<button class="key" data-key="${n}">${n}</button>`).join('')}
            <button class="key text" data-key="clear">Очистити</button>
            <button class="key" data-key="0">0</button>
            <button class="key text" data-key="back">⌫</button>
          </div>
        </div>
      </div>`;
    document.querySelectorAll('[data-key]').forEach(button=>{
      button.onclick=()=>{
        const key=button.dataset.key;
        if(key==='clear'){state.pin='';state.pinError='';render();return}
        if(key==='back'){state.pin=state.pin.slice(0,-1);render();return}
        if(state.pin.length<4)state.pin+=key;
        render();
        if(state.pin.length===4)login();
      };
    });
  }

  function login(){
    const config=state.config || {};
    if(state.pin===config.adminPin){
      state.user={id:'admin',name:'Адміністратор',role:'admin'};
      state.pin='';
      state.page='dashboard';
      render();
      return;
    }
    const found=(config.users||[]).find(x=>x.pin===state.pin);
    if(found){
      state.user={id:found.id,name:found.name,role:'bartender'};
      state.pin='';
      state.flow=null;
      render();
      return;
    }
    state.pinError='Невірний PIN';
    render();
    setTimeout(()=>{state.pin='';state.pinError='';render()},700);
  }

  function logout(){
    state.user=null;state.pin='';state.pinError='';state.flow=null;state.day=null;render();
  }

  function bartenderTop(){
    return `<div class="topbar"><div><h2>Бочка Стрийська</h2><div class="muted">${esc(state.user.name)}</div></div><button class="logout" id="logout">Вийти</button></div>`;
  }

  async function renderBartender(){
    if(state.flow){renderFlow(state.flow);return}
    app.innerHTML=bartenderTop()+`<div class="content"><div class="loader">Завантаження дня…</div></div>`;
    document.getElementById('logout').onclick=logout;
    try{
      const day=await API.readDay(today());
      state.day=day;
      const statuses=day.statuses||{};
      const flows=[
        ['morning','🌅','Ранок'],
        ['sales','🧾','Продажі'],
        ['incoming','🚚','Прихід'],
        ['evening','🌙','Вечір']
      ];
      app.innerHTML=bartenderTop()+`
        <div class="content">
          <div class="section-title"><div><h3>${human(today())}</h3><div class="muted">Дані записуються у Google Sheets</div></div></div>
          <div class="cards">
            ${flows.map(([kind,emoji,label])=>{
              const st=statuses[kind];
              return `<button class="action-card ${st?'done':''}" data-flow="${kind}">
                <span class="emoji">${emoji}</span><b>${label}</b>
                <span class="muted">${st?`внесено ${tm(st.time)} · ${esc(st.by)}`:'не внесено'}</span>
              </button>`;
            }).join('')}
          </div>
          <div class="card" style="margin-top:16px">
            <div class="list-row"><span>Google Sheets</span><span class="ok">● онлайн</span></div>
            <button class="btn secondary" id="refresh" style="margin-top:14px">Оновити</button>
          </div>
        </div>`;
      document.getElementById('logout').onclick=logout;
      document.getElementById('refresh').onclick=()=>renderBartender();
      document.querySelectorAll('[data-flow]').forEach(b=>b.onclick=()=>{state.flow=b.dataset.flow;render()});
    }catch(error){
      app.innerHTML=bartenderTop()+`<div class="content"><div class="notice error">${esc(error.message)}</div></div>`;
      document.getElementById('logout').onclick=logout;
    }
  }

  async function renderFlow(kind){
    const meta={
      morning:['🌅','Ранковий залишок','Фактична кількість на початок дня'],
      sales:['🧾','Продажі','Кількість проданого товару'],
      incoming:['🚚','Прихід','Кількість отриманого товару'],
      evening:['🌙','Вечірній залишок','Фактична кількість у кінці дня']
    }[kind];
    app.innerHTML=bartenderTop()+`<div class="content"><div class="loader">Завантаження…</div></div>`;
    document.getElementById('logout').onclick=logout;
    try{
      const day=state.day||await API.readDay(today());
      const values={};
      day.items.forEach(row=>values[row.item]=row[kind]??0);
      app.innerHTML=bartenderTop()+`
        <div class="content">
          <button class="btn secondary small" id="back">← Назад</button>
          <div class="card" style="margin-top:14px">
            <h3>${meta[0]} ${meta[1]}</h3><div class="muted">${meta[2]}</div>
            <div class="search"><input id="search" placeholder="Пошук товару…"></div>
            <div id="items"></div>
            <button class="btn" id="save" style="margin-top:16px">Зберегти</button>
          </div>
        </div>`;
      document.getElementById('logout').onclick=logout;
      document.getElementById('back').onclick=()=>{state.flow=null;render()};
      function draw(q=''){
        const rows=day.items.filter(r=>r.item.toLowerCase().includes(q.toLowerCase()));
        document.getElementById('items').innerHTML=rows.map(r=>`
          <div class="item-row"><div class="item-name">${esc(r.item)}</div>
          <input class="qty" type="number" step="0.5" inputmode="decimal" data-item="${esc(r.item)}" value="${esc(values[r.item])}"></div>`).join('');
        document.querySelectorAll('.qty').forEach(i=>i.oninput=()=>values[i.dataset.item]=i.value);
      }
      draw();
      document.getElementById('search').oninput=e=>draw(e.target.value);
      document.getElementById('save').onclick=async()=>{
        const btn=document.getElementById('save');
        btn.disabled=true;btn.textContent='Збереження…';
        const counts={};Object.entries(values).forEach(([k,v])=>counts[k]=Number(v)||0);
        try{
          await API.save(today(),kind,counts,state.user);
          state.flow=null;state.day=null;render();
        }catch(error){
          alert(error.message);btn.disabled=false;btn.textContent='Зберегти';
        }
      };
    }catch(error){
      app.innerHTML=bartenderTop()+`<div class="content"><div class="notice error">${esc(error.message)}</div></div>`;
      document.getElementById('logout').onclick=logout;
    }
  }

  function renderAdmin(){
    const [icon,title]=pages[state.page];
    app.innerHTML=`
      <div class="shell">
        <aside class="sidebar ${state.sidebar?'open':''}" id="sidebar">
          <div class="brand"><strong>🍒 Бочка Стрийська</strong><span class="muted">Адмін-панель V3</span></div>
          <nav class="nav">
            ${Object.entries(pages).map(([key,[ic,label]])=>`<button class="${state.page===key?'active':''}" data-page="${key}"><span class="icon">${ic}</span>${label}</button>`).join('')}
          </nav>
          <div class="sidebar-bottom">
            <div class="user-chip"><b>${esc(state.user.name)}</b><div class="muted">Адміністратор</div></div>
            <button class="logout" id="logout">Вийти</button>
          </div>
        </aside>
        <main class="main">
          <header class="topbar"><button class="btn secondary small mobile-menu" id="menu">☰</button><div><h2>${icon} ${title}</h2></div><span class="muted">${human(today())}</span></header>
          <div class="content" id="page"><div class="loader">Завантаження…</div></div>
        </main>
      </div>`;
    document.getElementById('logout').onclick=logout;
    const menu=document.getElementById('menu');
    if(menu)menu.onclick=()=>{state.sidebar=!state.sidebar;document.getElementById('sidebar').classList.toggle('open')};
    document.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>{state.page=b.dataset.page;state.sidebar=false;render()});
    if(state.page==='dashboard')pageDashboard();
    else if(state.page==='reconcile')pageReconcile();
    else if(state.page==='archive')pageArchive();
    else if(state.page==='bartenders')pageBartenders();
    else if(state.page==='items')pageItems();
    else pageSettings();
  }

  async function pageDashboard(){
    const page=document.getElementById('page');
    try{
      const data=await API.readDay(today());
      const statuses=data.statuses||{};
      const kinds=[['morning','Ранок'],['sales','Продажі'],['incoming','Прихід'],['evening','Вечір']];
      page.innerHTML=`
        <div class="cards">
          ${kinds.map(([k,l])=>`<div class="card metric"><b class="${statuses[k]?'ok':'warn'}">${statuses[k]?'✓':'⏳'}</b><strong>${l}</strong><div class="muted">${statuses[k]?`${tm(statuses[k].time)} · ${esc(statuses[k].by)}`:'очікується'}</div></div>`).join('')}
        </div>
        <div class="card" style="margin-top:16px">
          <div class="section-title"><div><h3>Сьогоднішні дані</h3><div class="muted">${human(today())}</div></div><button class="btn secondary small" id="refreshDash">Оновити</button></div>
          ${dayTable(data)}
        </div>`;
      document.getElementById('refreshDash').onclick=()=>pageDashboard();
    }catch(error){page.innerHTML=`<div class="notice error">${esc(error.message)}</div>`}
  }

  function dayTable(data){
    return `<div class="table-wrap"><table><tr><th>Товар</th><th class="num">Ранок</th><th class="num">Продажі</th><th class="num">Прихід</th><th class="num">Вечір</th><th class="num">Різниця</th></tr>
      ${data.items.map(r=>`<tr><td>${esc(r.item)}</td><td class="num">${r.morning}</td><td class="num">${r.sales}</td><td class="num">${r.incoming}</td><td class="num">${r.evening}</td><td class="num">${r.difference??'—'}</td></tr>`).join('')}
    </table></div>`;
  }

  async function pageReconcile(){
    const page=document.getElementById('page');
    const date=state.selectedDate||today();
    page.innerHTML=`<div class="card"><div class="toolbar"><div class="field"><label class="muted">Ранкова дата</label><input id="recDate" type="date" value="${date}"></div></div><div id="recBody"><div class="loader">Завантаження…</div></div></div>`;
    document.getElementById('recDate').onchange=e=>{state.selectedDate=e.target.value;pageReconcile()};
    try{
      const d=await API.reconcile(date),s=d.summary;
      document.getElementById('recBody').innerHTML=`
        <div class="cards" style="margin-top:16px">
          <div class="card metric"><b class="ok">${s.matches}</b><span>Співпало</span></div>
          <div class="card metric"><b class="bad">−${s.shortage}</b><span>Нестача</span></div>
          <div class="card metric"><b class="warn">+${s.surplus}</b><span>Надлишок</span></div>
          <div class="card metric"><b>${s.differences}</b><span>Розбіжностей</span></div>
        </div>
        <div class="notice"><b>Вечір ${human(d.previousDate)} → Ранок ${human(d.date)}</b></div>
        <div class="table-wrap"><table><tr><th>Товар</th><th class="num">Вечір учора</th><th class="num">Ранок сьогодні</th><th class="num">Різниця</th></tr>
        ${d.items.map(r=>{const c=r.difference===0?'diff-zero':r.difference<0?'diff-minus':'diff-plus';return `<tr><td>${esc(r.item)}</td><td class="num">${r.eveningYesterday}</td><td class="num">${r.morningToday}</td><td class="num"><span class="${c}">${r.difference>0?'+':''}${r.difference}</span></td></tr>`}).join('')}
        </table></div>`;
    }catch(error){document.getElementById('recBody').innerHTML=`<div class="notice error">${esc(error.message)}</div>`}
  }

  async function pageArchive(){
    const page=document.getElementById('page');
    const date=state.selectedDate||today();
    page.innerHTML=`<div class="card"><div class="toolbar"><div class="field"><label class="muted">Дата</label><input id="archiveDate" type="date" value="${date}"></div><button class="btn secondary" id="loadArchive">Відкрити день</button></div><div id="archiveBody"><div class="loader">Завантаження…</div></div></div>`;
    document.getElementById('archiveDate').onchange=e=>state.selectedDate=e.target.value;
    document.getElementById('loadArchive').onclick=()=>pageArchive();
    try{
      const data=await API.readDay(date);
      document.getElementById('archiveBody').innerHTML=`<div class="notice"><b>${human(date)}</b></div>${dayTable(data)}`;
    }catch(error){document.getElementById('archiveBody').innerHTML=`<div class="notice error">${esc(error.message)}</div>`}
  }

  async function pageBartenders(){
    const page=document.getElementById('page');
    try{
      state.config=await API.config();
      page.innerHTML=`
        <div class="card">
          <div class="section-title"><div><h3>Бармени</h3><div class="muted">Користувачі зберігаються у Google Sheets</div></div><button class="btn" id="addUser">+ Додати</button></div>
          <div id="users">${(state.config.users||[]).map(u=>`<div class="list-row"><div><b>${esc(u.name)}</b><div class="muted">PIN ${esc(u.pin)}</div></div><button class="btn danger small" data-del="${u.id}">Видалити</button></div>`).join('')}</div>
        </div>`;
      document.getElementById('addUser').onclick=async()=>{
        const name=prompt('Ім’я бармена:');if(!name)return;
        const pin=prompt('PIN, 4 цифри:');if(!/^\d{4}$/.test(pin||'')){alert('PIN має містити 4 цифри');return}
        try{await API.addUser(name.trim(),pin);await pageBartenders()}catch(e){alert(e.message)}
      };
      document.querySelectorAll('[data-del]').forEach(b=>b.onclick=async()=>{if(confirm('Видалити бармена?')){try{await API.deleteUser(b.dataset.del);await pageBartenders()}catch(e){alert(e.message)}}});
    }catch(error){page.innerHTML=`<div class="notice error">${esc(error.message)}</div>`}
  }

  async function pageItems(){
    const page=document.getElementById('page');
    const date=state.selectedDate||today();
    try{
      const data=await API.readDay(date);
      page.innerHTML=`<div class="card"><div class="section-title"><div><h3>Товари</h3><div class="muted">Список із колонки A Google Sheets</div></div><span class="badge">${data.items.length} позицій</span></div>
      ${data.items.map(r=>`<div class="list-row"><span>${esc(r.item)}</span></div>`).join('')}
      <div class="notice"><span class="muted">Додавання або видалення товарів роби в Google Таблиці, щоб не пошкодити формули денних листів.</span></div></div>`;
    }catch(error){page.innerHTML=`<div class="notice error">${esc(error.message)}</div>`}
  }

  function pageSettings(){
    const page=document.getElementById('page');
    page.innerHTML=`
      <div class="card">
        <h3>PIN адміністратора</h3><div class="muted">Зберігається у Google Sheets</div>
        <div class="toolbar" style="margin-top:14px"><div class="field"><input id="adminPin" maxlength="4" inputmode="numeric" placeholder="Новий PIN"></div><button class="btn" id="savePin">Зберегти</button></div>
      </div>
      <div class="card">
        <h3>Підключення</h3>
        <div class="list-row"><span>Google Sheets API</span><span class="ok">● онлайн</span></div>
        <button class="btn secondary" id="ping" style="margin-top:14px">Перевірити</button><div id="pingResult"></div>
      </div>`;
    document.getElementById('savePin').onclick=async()=>{
      const pin=document.getElementById('adminPin').value;
      if(!/^\d{4}$/.test(pin)){alert('PIN має містити 4 цифри');return}
      try{await API.setAdminPin(pin);state.config=await API.config();alert('PIN змінено')}catch(e){alert(e.message)}
    };
    document.getElementById('ping').onclick=async()=>{
      const el=document.getElementById('pingResult');el.innerHTML='<div class="loader">Перевірка…</div>';
      try{await API.ping();el.innerHTML='<div class="notice success">Підключення працює.</div>'}catch(e){el.innerHTML=`<div class="notice error">${esc(e.message)}</div>`}
    };
  }

  bootstrap();
})();
