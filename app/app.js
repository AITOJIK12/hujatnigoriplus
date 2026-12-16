'use strict';
(() => {
  if (!Element.prototype.replaceChildren) {
    Element.prototype.replaceChildren=function(...items){this.textContent='';this.append(...items);};
  }
  const $ = id => document.getElementById(id);
  const el = (tag, cls, text) => {
    const x=document.createElement(tag);
    if(cls) x.className=cls;
    if(text!==undefined) x.textContent=text;
    return x;
  };
  const icon = name => { const node=el('i','ico i-'+name);node.setAttribute('aria-hidden','true');return node; };
  const btn = (cls,text,action) => {const b=el('button',cls,text);b.type='button';b.onclick=action;return b;};
  const norm = str=>str.toLowerCase().normalize('NFC').replace(/[қғҷҳӯӣё]/g,c=>({'қ':'к','ғ':'г','ҷ':'ч','ҳ':'х','ӯ':'у','ӣ':'и','ё':'е'})[c]).replace(/[_\s—–-]+/g,' ').trim();
  const menu=[
    ['lessons','Нақшаҳои дарсӣ','NotebookPen','#16a34a'],
    ['calendar','Нақшаҳои тақвимӣ','CalendarDays','#2563eb'],
    ['class','Соатҳои тарбиявӣ','GraduationCap','#9333ea'],
    ['quiz','Саволномаҳо','ListChecks','#ea580c'],
    ['slides','Презентатсияҳо','Presentation','#0891b2'],
    ['visual','Айёниятҳо','Images','#db2777'],
    ['docs','Ҳуҷҷатҳо','FileText','#4f46e5'],
    ['events','Сенарияҳо','Theater','#0d9488']
  ];
  const sectionOf=id=>menu.find(m=>m[0]===id)||menu[6];
  const local=!!$('subjectsOnly') || location.protocol==='file:' || location.protocol==='content:';
  const scope=location.pathname.replace(/index\.html$/,'');
  const storageKey='omuzgor.favorites.v1.'+scope;
  const noticeKey='omuzgor.seen.'+scope;
  let data,version='',ready=false,loading=false,lastCheck=0,messageTimer;
  let grade=5,view='home',choice='',subject='',section='',format='',limit=30;
  let favorites=new Set(),unread=new Set();
  const active=()=>data.grades.find(g=>g.grade===grade);
  const list=()=>active().items;
  const size=n=>n<1024?n+' байт':n<1048576?Math.round(n/1024)+' КБ':(n/1048576).toFixed(1).replace('.',',')+' МБ';
  function read(key){
    try{const a=JSON.parse(localStorage.getItem(key));if(Array.isArray(a))return a;}catch{}
    return null;
  }
  function persist(key,arr){
    try{localStorage.setItem(key,JSON.stringify(arr));return true;}catch{return false;}
  }
  function signal(text){
    clearTimeout(messageTimer);$('toast').textContent=text;$('toast').hidden=false;
    messageTimer=setTimeout(()=>{$('toast').hidden=true;},2800);
  }
  function close(){if($('modal').open)$('modal').close();$('details').replaceChildren();$('modalTitle').textContent='';}
  function dialog(title){
    $('modalTitle').textContent=title;$('details').replaceChildren();
    if(!$('modal').open)$('modal').showModal();
    $('modal').scrollTop=0;return $('details');
  }
  function resetFilter(){subject=section=format='';limit=30;}
  function go(name,value=''){
    if(!ready)return;
    close();view=name;choice=value;resetFilter();$('search').value='';render();window.scrollTo(0,0);
  }
  function back(){
    if($('modal').open){close();return;}
    if(view==='home'&&!$('search').value)go('menu');
    else if(view==='subject')go('subjects');
    else if(view==='saved'||view==='all')go('menu');
    else go('home');
  }
  function alertKey(r){return r.id+':'+r.rev;}
  function seen(){
    list().forEach(r=>unread.delete(alertKey(r)));
    persist(noticeKey,data.grades.flatMap(g=>g.items.map(alertKey)).filter(k=>!unread.has(k)));
  }
  function onUpdate(next){
    const before=read(noticeKey);
    const keys=next.grades.flatMap(g=>g.items.map(alertKey));
    const prev=new Set(before||keys);
    unread=new Set(keys.filter(k=>!prev.has(k)));
    if(!before||!unread.size)persist(noticeKey,keys);

    const present=new Set(next.grades.flatMap(g=>g.items.map(r=>r.id)));
    favorites=new Set((read(storageKey)||[...favorites]).filter(k=>present.has(k)));
    persist(storageKey,[...favorites]);
  }
  function toggle(r){
    if(favorites.has(r.id))favorites.delete(r.id);else favorites.add(r.id);
    if(!persist(storageKey,[...favorites]))signal('Хатчӯб то бастани барнома нигоҳ дошта мешавад.');
    render();
  }
  function showFile(r){
    const panel=dialog(r.title);
    panel.append(el('p','desc','Синфи '+grade+' · '+r.subject+' · '+size(r.bytes)));
    if(r.excerpt)panel.append(el('p','note',r.excerpt));
    else panel.append(el('p','desc','Пешнамоиши матн дастрас нест.'));
    const on=favorites.has(r.id);
    const b=btn('secondary',on?'Аз писандидаҳо хориҷ кардан':'Ба писандидаҳо илова кардан',()=>{close();toggle(r);});
    b.prepend(icon(on?'BookmarkCheck':'Bookmark'));panel.append(b);
  }
  function item(r){
    const row=el('article','item'),s=sectionOf(r.section);
    const b=btn('open','',()=>showFile(r));
    const img=el('span','fileicon');img.style.setProperty('--accent',s[3]);img.append(icon(s[2]));
    const copy=el('div','copy');
    const name=el('bdi','filename',r.title);
    copy.append(name,el('span','meta',r.subject+' · '+size(r.bytes)));b.append(img,copy);
    const saved=favorites.has(r.id);
    const mark=btn('round mark','',()=>toggle(r));mark.append(icon(saved?'BookmarkCheck':'Bookmark'));
    mark.setAttribute('aria-pressed',String(saved));
    mark.setAttribute('aria-label',(saved?'Хориҷ кардан аз писандидаҳо — ':'Илова кардан ба писандидаҳо — ')+r.title);
    row.append(b,mark);return row;
  }
  function entry(symbol,name,action,n){
    const e=btn('choose','',action);e.append(icon(symbol),el('span','subjectname',name));
    if(n!==undefined)e.append(el('small','',n+' мавод'));
    e.append(icon('ChevronRight'));
    $('results').append(e);
    return e;
  }
  function message(name,text,symbol='FolderOpen'){
    const box=el('div','notice');box.append(icon(symbol),el('h2','',name));
    if(text)box.append(el('p','',text));$('results').append(box);
  }
  function subjects(){
    const counts=new Map();
    list().forEach(r=>counts.set(r.subject,(counts.get(r.subject)||0)+1));
    function rows(names){
      names.forEach(s=>entry('BookOpen',s,()=>go('subject',s),counts.get(s)||0));
    }
    rows(active().subjects);
    $('results').append(el('h3','subhead','Машғулиятҳои иловагӣ'));rows(active().extra);
    rows([...counts.keys()].filter(s=>!active().subjects.includes(s)&&!active().extra.includes(s)));
  }
  function about(){
    const panel=dialog('МАВОДҲОИ ОМӮЗГОР');
    panel.append(el('p','desc','USMON APPS'),
      el('p','',local?'Пешнамоиши тарҳ. Барои дидани файлҳои GitHub саҳифаи онлайни барномаро кушоед.':
      'Ҳангоми истифодаи барнома феҳрист ҳар дақиқа навсозиҳоро месанҷад. Барои нигоҳ доштани мавод дар писандидаҳо нишони хатчӯбро пахш кунед.'),
      btn('primary','Фаҳмо',close));
  }
  function settings(){
    entry('LibraryBig','Ҳамаи маводҳо',()=>go('all'));
    entry('Bookmark','Писандидаҳо',()=>go('saved'));
    if(local && typeof window.setupMavod==='function')window.setupMavod({entry,dialog,btn,el,close});
    if(!local)entry('RefreshCw','Нав кардани феҳрист',()=>sync(true)).id='sync';
    entry('Info','Дар бораи барнома',about);
  }
  function filters(){
    const panel=dialog('Филтри маводҳо');
    function field(labelText,allText,values,selected,kind){
      const label=el('label','',labelText);const field=el('select');
      const options=[...new Set(values)];
      for(const val of ['',...options]){
        const opt=el('option','',!val?allText:kind?sectionOf(val)[1]:val);opt.value=val;
        opt.selected=val===selected;field.append(opt);
      }
      label.append(field);panel.append(label);return field;
    }
    const a=view==='subject'?null:field('Фан','Ҳамаи фанҳо',list().map(r=>r.subject),subject);
    const b=view==='category'?null:field('Бахш','Ҳамаи бахшҳо',list().map(r=>r.section),section,true);
    const c=field('Формати файл','Ҳамаи форматҳо',list().map(r=>r.ext),format);
    const pair=el('div','pair');
    pair.append(btn('secondary','Тоза кардан',()=>{resetFilter();close();render();}),
      btn('primary','Нишон додан',()=>{subject=a?a.value:'';section=b?b.value:'';format=c.value;limit=30;close();render();}));
    panel.append(pair);
  }
  function home(){
    for(const [key,title,sym,color] of menu){
      const b=btn('category','',()=>go('category',key));b.dataset.section=key;
      b.style.setProperty('--accent',color);b.append(icon(sym),el('span','',title));
      $('categories').append(b);
    }
    for(let n=5;n<=11;n++){
      const b=btn('grade',String(n),()=>{grade=n;resetFilter();render();});
      b.setAttribute('aria-label','Синфи '+n);$('grades').append(b);
    }
  }
  function render(){
    if(!ready)return;
    const isHome=view==='home',query=norm($('search').value),current=list();
    const labels={subjects:'Фанҳои синфи '+grade,downloads:'Боргириҳо',menu:'Меню',subject:choice,
      saved:'Писандидаҳо',news:'Огоҳиномаҳо',all:'Ҳамаи маводҳо',category:sectionOf(choice)[1],home:query?'Натиҷаҳои ҷустуҷӯ':'Ҳамаи маводҳо'};
    const root=isHome&&!query;
    $('bell').classList.toggle('fresh',current.some(r=>unread.has(alertKey(r))));
    $('left').replaceChildren(icon(root?'Menu':'ArrowLeft'));
    $('left').setAttribute('aria-label',root?'Меню':'Бозгашт');
    $('welcome').hidden=!isHome;$('clear').hidden=!$('search').value;$('categories').hidden=!!query;
    $('title').textContent=labels[view];$('bar').hidden=root&&!current.length;
    $('results').replaceChildren();$('count').textContent='';$('more').hidden=true;
    $('tags').replaceChildren();$('tags').hidden=true;$('filters').hidden=true;
    const tab=view==='subject'?'subjects':view==='saved'||view==='all'?'menu':view==='category'?'home':view;
    document.querySelectorAll('nav button').forEach(button=>{
      if(button.dataset.tab===tab)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');
    });
    document.querySelectorAll('.grade').forEach((button,i)=>{
      button.setAttribute('aria-pressed',String(i+5===grade));
      button.disabled=false;
    });
    if(view==='menu'){settings();return;}
    if(view==='subjects'){subjects();return;}
    if(view==='downloads'){message('Ҳоло боргирӣ нест','', 'Download');return;}
    if(view==='news'){
      const recent=current.filter(r=>unread.has(alertKey(r)));
      if(!recent.length)message('Огоҳиномаи нав нест','','Bell');
      else{
        recent.forEach(r=>$('results').append(item(r)));
        $('results').append(btn('secondary','Ҳамаро хондам',()=>{seen();render();}));
      }
      return;
    }
    if(root&&!current.length)return;
    $('filters').hidden=current.length===0;
    [subject,section,format].forEach((v,i)=>{
      if(!v)return;$('tags').hidden=false;
      const chip=btn('chip',i===1?sectionOf(v)[1]:v,()=>{if(!i)subject='';if(i===1)section='';if(i===2)format='';limit=30;render();});
      chip.append(icon('X'));$('tags').append(chip);
    });
    const terms=query.split(' ').filter(Boolean);
    const found=current.filter(r=>{
      if(view==='subject'&&r.subject!==choice||view==='category'&&r.section!==choice||
        view==='saved'&&!favorites.has(r.id)||subject&&subject!==r.subject||section&&section!==r.section||format&&format!==r.ext)return false;
      if(!terms.length)return true;
      const text=norm([r.title,r.subject,sectionOf(r.section)[1],r.kind].join(' '));
      return terms.every(t=>text.includes(t));
    });
    $('count').textContent=found.length+' мавод';
    if(!found.length){
      if(query||subject||section||format)message('Мавод ёфт нашуд','Калимаи дигарро нависед ё филтрро тоза кунед.','Search');
      else if(view==='saved')message('Маводи писандида нест','','Bookmark');
      else if(view==='subject')message('Барои ин фан ҳоло мавод нест','Синфи '+grade);
      else message('Дар ин бахш ҳоло мавод нест','Синфи '+grade);
      return;
    }
    found.slice(0,limit).forEach(r=>$('results').append(item(r)));
    $('more').hidden=found.length<=limit;
  }
  function blocked(text='Пайвасти интернетро санҷед'){
    ready=false;close();$('main').hidden=true;
    $('connection').hidden=false;$('retry').hidden=false;
    $('statusIcon').className='ico i-WifiOff';$('status').textContent=text;
    $('results').replaceChildren();$('toast').hidden=true;$('bell').classList.remove('fresh');
  }
  function show(result){
    if(result!==data){close();onUpdate(result);}
    data=result;
    if(subject&&!list().some(r=>r.subject===subject))subject='';
    if(section&&!list().some(r=>r.section===section))section='';
    if(format&&!list().some(r=>r.ext===format))format='';
    $('connection').hidden=true;$('main').hidden=false;ready=true;render();
  }
  function valid(result){
    return !!result&&result.schema===3&&Array.isArray(result.grades)&&result.grades.length===7&&
      result.grades.every((g,i)=>g.grade===5+i&&Array.isArray(g.subjects)&&Array.isArray(g.extra)&&
      Array.isArray(g.items)&&g.items.every(item=>['id','title','section','kind','ext','subject','excerpt'].every(k=>
        typeof item[k]==='string')&&Number.isFinite(item.bytes)));
  }
  async function get(path,controller){
    const response=await fetch(path,{cache:'no-store',signal:controller.signal,credentials:'omit'});
    if(!response.ok)throw Error('HTTP '+response.status);
    return response;
  }
  async function sync(manual=false){
    if(local||loading)return;
    if(navigator.onLine===false){blocked();return;}
    loading=true;$('retry').disabled=true;
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),18000);
    try{
      const info=await (await get('version.json?t='+Date.now(),controller)).json();
      if(!/^[0-9a-f]{64}$/.test(info.v))throw Error('version');
      if(!data||version!==info.v){
        const bytes=await (await get('catalog.json?v='+info.v,controller)).arrayBuffer();
        if(window.crypto&&window.crypto.subtle){
          const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
          if(hash!==info.v)throw Error('catalog changed during update');
        }
        const result=JSON.parse(new TextDecoder('utf-8').decode(bytes));
        if(!valid(result)||navigator.onLine===false)throw Error('invalid');
        const already=!!data;
        show(result);version=info.v;
        if(already||manual)signal('Феҳрист нав шуд.');
      }else{
        if(!navigator.onLine)throw Error('offline');
        if(!ready)show(data);
        if(manual)signal('Феҳрист нав аст.');
      }
      lastCheck=Date.now();
    }catch{
      blocked(navigator.onLine?'Феҳрист бор нашуд. Боз кӯшиш кунед.':'Пайвасти интернетро санҷед');
    }finally{
      clearTimeout(timer);loading=false;$('retry').disabled=false
    }
  }
  $('close').onclick=close;
  $('modal').addEventListener('click',e=>{if(e.target===$('modal'))close();});
  $('left').onclick=back;$('bell').onclick=()=>go('news');
  $('filters').onclick=filters;$('retry').onclick=()=>sync(true);
  $('search').oninput=()=>{resetFilter();render();};
  $('search').onkeydown=e=>{if(e.key==='Enter')e.currentTarget.blur();};
  $('clear').onclick=()=>{$('search').value='';resetFilter();render();$('search').focus();};
  $('more').onclick=()=>{limit+=30;render();};
  document.querySelectorAll('nav button').forEach(b=>{b.onclick=()=>go(b.dataset.tab);});
  home();
  if(local){
    // The standalone design preview only knows subject labels. No material data is embedded.
    const labels=document.getElementById('subjectsOnly');
    const fields=labels?JSON.parse(labels.textContent):{subjects:{},extra:[]};
    show({schema:3,grades:Array.from({length:7},(_,i)=>({grade:i+5,subjects:fields.subjects[i+5]||[],extra:fields.extra,items:[]}))});
  }else{
    window.addEventListener('offline',()=>blocked());
    window.addEventListener('online',()=>sync());
    document.addEventListener('visibilitychange',()=>{
      if(!document.hidden&&(!ready||Date.now()-lastCheck>=10000))sync();
    });
    window.addEventListener('pageshow',e=>{if(e.persisted)sync();});
    setInterval(()=>{if(!document.hidden)sync();},60000);
    sync();
  }
})();
