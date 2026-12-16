'use strict';
(() => {
  if (!Element.prototype.replaceChildren) {
    Element.prototype.replaceChildren=function(...items){this.textContent='';this.append(...items);};
  }
  const probe=document.createElement('div');
  probe.style.cssText='display:flex;flex-direction:column;row-gap:1px;position:absolute;visibility:hidden;';
  probe.append(document.createElement('div'),document.createElement('div'));
  document.body.append(probe);
  if(!probe.scrollHeight)document.documentElement.classList.add('noGap');
  probe.remove();
  // Only the separate demonstration file embeds an immutable snapshot.
  const demo = window.MAVOD_PREVIEW || null;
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
  const symbols={"Нақшаҳои дарсӣ":["NotebookPen",""],"Варақаҳои корӣ":["ClipboardList","gold"],"Санҷишҳо":["ListChecks","blue"],"Саволномаҳои тестӣ":["ListChecks","blue"],"Презентатсияҳо":["Presentation","rose"],"Айёниятҳо":["Image","lilac"]};
  function styleOf(row){
    if(Object.hasOwnProperty.call(symbols,row.kind))return symbols[row.kind];
    if(/^(PNG|TIFF?|BMP|GIF|JPE?G|WEBP)$/.test(row.ext))return ['Image','lilac'];
    if(/^(PDF|PPTX?|ODP)$/.test(row.ext))return [row.ext==='PDF'?'FileText':'Presentation','rose'];
    if(/^(XLSX?|CSV|ODS)$/.test(row.ext))return ['FileSpreadsheet',''];
    return ['FileText','blue'];
  }
  function emblem(name,color){const span=el('span','sigil soft '+color);span.append(icon(name));return span;}
  const labels={all:'Ҳамаи маводҳо',subjects:'Фанҳои таълимӣ',saved:'Писандидаҳо'};
  const size=bytes=> bytes<1024?bytes+' байт':bytes<1048576?Math.round(bytes/1024)+' КБ':(bytes/1048576).toFixed(1).replace('.',',')+' МБ';
  let data=null,grade=5,view='all',subject='',kind='',format='',limit=30;
  let version='',loading=false,ready=false,lastCheck=0,messageTimer;
  let favorites=new Set();
  const key='omuzgor.favorites.v1.'+(demo?'demo':location.pathname.replace(/index\.html$/,''));
  try {favorites=new Set(JSON.parse(localStorage.getItem(key)||'[]').filter(x=>typeof x==='string'));}catch{}
  const active=()=>data.grades.find(x=>x.grade===grade);
  const list=()=>active().items;
  function tally(){
    const counts=new Map();
    for(const row of list())counts.set(row.subject,(counts.get(row.subject)||0)+1);
    return counts;
  }
  function signal(text){
    clearTimeout(messageTimer);$('toast').textContent=text;$('toast').hidden=false;
    messageTimer=setTimeout(()=>{$('toast').hidden=true;},2800);
  }
  function reset(){
    subject=kind=format='';$('query').value='';limit=30;
  }
  function selectTab(name,choose=''){
    view=name;reset();subject=choose;
    if(ready)render();
    window.scrollTo(0,0);
  }
  function fillOptions(field,options,chosen){
    field.replaceChildren();
    for(const [value,title] of options){
      let option=el('option','',title);option.value=String(value);
      option.selected=(String(value)===String(chosen));field.appendChild(option);
    }
  }
  function markButton(button,row){
    const on=favorites.has(row.id);
    button.setAttribute('aria-pressed',String(on));
    button.setAttribute('aria-label',(on?'Аз писандидаҳо хориҷ кардан — ':'Ба писандидаҳо илова кардан — ')+row.title);
    button.replaceChildren(icon(on?'BookmarkCheck':'Bookmark'));
  }
  function toggle(row){
    if(favorites.has(row.id))favorites.delete(row.id);else favorites.add(row.id);
    let ok=true;
    try{localStorage.setItem(key,JSON.stringify([...favorites]));}catch{ok=false;}
    render();
    if(!ok)signal('Нишона фақат то бастани ин равзана мемонад.');
  }
  function tile(row){
    const [symbol,color]=styleOf(row);
    const box=el('article','tile soft '+color);
    const type=el('div','kind');type.append(emblem(symbol,color),el('span','',row.kind));
    const top=el('h3');
    const open=btn('hit',row.title,()=>details(row));top.append(open);
    const star=btn('circle star','',()=>toggle(row));
    markButton(star,row);
    const meta=el('div','meta');
    meta.append(el('span','ext',row.ext),el('span','',size(row.bytes)),icon('ArrowRight'));
    box.append(type,top,el('p','sub',row.subject),meta,star);
    return box;
  }
  function noResults(text,description,action,actionText='Тоза кардан'){
    const box=el('div','message');box.append(icon(view==='saved'?'Bookmark':'FolderOpen'),el('h2','',text));
    if(description)box.append(el('p','',description));
    if(action)box.append(btn('line',actionText,action));$('results').append(box);
  }
  function group(names,counts,heading){
    if(!names.length)return;
    if(heading)$('results').append(el('h3','sectionTitle',heading));
    const area=el('div','subjects');
    names.sort((a,b)=>Number(counts.has(b))-Number(counts.has(a)));
    for(const name of names){
      const count=counts.get(name)||0;
      const box=btn('subcard','',()=>selectTab('all',name));
      box.disabled=!count;
      box.append(icon(count?'BookOpenCheck':'BookOpen'),el('span','',name),el('span','',count+' мавод'));
      area.appendChild(box);
    }
    $('results').appendChild(area);
  }
  function render(){
    if(!ready)return;
    const current=active(), rows=current.items, counts=tally();
    const isSubjects=view==='subjects';
    const query=norm($('query').value),terms=query.split(' ').filter(Boolean);
    const matches=val=>{const value=norm(val);return terms.every(term=>value.includes(term));};
    const mainCount=current.subjects.filter(s=>counts.has(s)).length;
    const extras=[...counts.keys()].filter(s=>!current.subjects.includes(s));
    $('gradeLabel').textContent='Синфи '+grade;
    $('chooseGrade').hidden=data.grades.length<2;
    $('gradeLabel').classList.toggle('multi',data.grades.length>1);
    fillOptions($('grade'),data.grades.map(g=>[g.grade,'Синфи '+g.grade]),grade);
    $('summary').textContent=isSubjects?'Мавод дар '+mainCount+' аз '+current.subjects.length+' фан':
      rows.length+' мавод'+(mainCount&&!extras.length?' аз '+mainCount+' фан':'');
    $('query').placeholder=isSubjects?'Ҷустуҷӯи фан':'Ҷустуҷӯ аз рӯйи ном ё фан';
    $('query').setAttribute('aria-label',$('query').placeholder);
    $('clear').hidden=!$('query').value;
    $('heading').textContent=labels[view];
    $('filters').hidden=isSubjects;
    document.querySelectorAll('nav button').forEach(b=>{
      if(b.dataset.tab===view)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
    });
    $('tags').replaceChildren();
    const filters=[subject,kind,format];
    filters.forEach((value,index)=>{
      if(!value)return;
      const tag=btn('chip',value,()=>{if(index===0)subject='';if(index===1)kind='';if(index===2)format='';limit=30;render();});
      tag.setAttribute('aria-label','Бекор кардан — '+value);tag.append(icon('X'));$('tags').append(tag);
    });
    const n=filters.filter(Boolean).length;
    $('activeCount').textContent=n;$('activeCount').hidden=!n;$('tags').hidden=!n;
    $('results').replaceChildren();$('more').hidden=true;
    const clearAll=()=>{reset();render();};
    if(isSubjects){
      const core=current.subjects.filter(matches), extra=current.extra.filter(matches);
      const misc=extras.filter(s=>!current.extra.includes(s)&&matches(s));
      if(!core.length)$('heading').textContent='Натиҷаҳои ҷустуҷӯ';
      group(core,counts,'');group(extra,counts,'Машғулиятҳои иловагӣ');group(misc,counts,'Дигар маводҳо');
      if(!core.length&&!extra.length&&!misc.length)noResults('Фан ёфт нашуд','Номи фанро кӯтоҳтар нависед.',clearAll);
      $('countText').textContent=(core.length+extra.length+misc.length)+' натиҷа';
      return;
    }
    const found=rows.filter(r=>(view!=='saved'||favorites.has(r.id))&&
      (!subject||subject===r.subject)&&(!kind||kind===r.kind)&&(!format||format===r.ext)&&
      (!query||matches([r.title,r.subject,r.kind,r.ext].join(' '))));
    if(query||n)$('heading').textContent='Натиҷаҳо ('+found.length+')';
    $('countText').textContent=found.length+' мавод';
    if(!found.length){
      if(query||n)noResults('Мавод ёфт нашуд','Калимаи дигарро нависед ё филтрро тоза кунед.',clearAll);
      else if(view==='saved')noResults('Ҳоло маводи писандида нест','Барои нигоҳ доштани мавод дар паҳлуи номаш аломати хатчӯбро пахш кунед.',()=>selectTab('all'),'Ба феҳрист');
      else noResults('Ҳоло мавод нест','Ҳуҷҷатҳои нав баъди нашр дар ҳамин ҷо пайдо мешаванд.');
      return;
    }
    const gallery=el('div','gallery');
    for(const row of found.slice(0,limit))gallery.appendChild(tile(row));
    $('results').append(gallery);$('more').hidden=found.length<=limit;
  }
  function sheet(title,symbol,color=''){
    $('dialogTitle').textContent=title;
    $('dialogIcon').replaceChildren(emblem(symbol,color));
    $('body').replaceChildren();
    if(!$('sheet').open)$('sheet').showModal();
    $('sheet').scrollTop=0;
    return $('body');
  }
  function close(){if($('sheet').open)$('sheet').close();$('body').replaceChildren();}
  function details(row){
    const body=sheet(row.title,...styleOf(row));
    body.append(el('p','detail','Синфи '+grade+' · '+row.subject),
      el('p','detail',row.kind+' · '+row.ext+' · '+size(row.bytes)));
    if(row.excerpt){
      const note=el('div','note');note.append(el('h3','','Пешнамоиш'),el('p','',row.excerpt));body.append(note);
    }else{body.append(el('p','note','Пешнамоиши матни ин файл дастрас нест.'));}
    const hint=el('div','footnote');
    hint.append(icon('LockKeyhole'),el('span','','Дар ин нусха боргирӣ фаъол нест. Дар барномаи Android мавод пас аз тамошои реклама дастрас мешавад.'));
    const on=favorites.has(row.id);
    const favorite=btn('line',on?'Аз писандидаҳо хориҷ кардан':'Ба писандидаҳо илова кардан',()=>{close();toggle(row);});
    favorite.prepend(icon(on?'BookmarkCheck':'Bookmark'));body.append(hint,favorite);
  }
  function showFilters(){
    const body=sheet('Филтри маводҳо','SlidersHorizontal');
    const make=(k,title,placeholder,selection)=>{
      const label=el('label','',title),sel=el('select');
      const entries=[...new Set(list().map(s=>s[k]))].sort((a,b)=>a.localeCompare(b,'tg'));
      fillOptions(sel,[['',placeholder],...entries.map(v=>[v,v])],selection);
      label.appendChild(sel);body.appendChild(label);return sel;
    };
    const a=make('subject','Фан','Ҳамаи фанҳо',subject);
    const b=make('kind','Навъи мавод','Ҳамаи навъҳо',kind);
    const c=make('ext','Формати файл','Ҳамаи форматҳо',format);
    const pair=el('div','pair');
    pair.append(btn('line','Тоза кардан',()=>{subject=kind=format='';limit=30;close();render();}),
      btn('primary','Нишон додан',()=>{subject=a.value;kind=b.value;format=c.value;limit=30;close();render();}));
    body.append(pair);
  }
  function about(){
    const body=sheet('Маводҳои омӯзгор','BookOpen');
    body.append(el('p','detail','USMON APPS'),
      el('p','',demo?'Ин пешнамоиши санҷишӣ аз се ҳуҷҷати аввали синфи 5 сохта шудааст. Он ба GitHub пайваст нест.':
      'Феҳрист ҳангоми кушодан ва ҳар дақиқа дар вақти истифода нав мешавад. Барои санҷиши фаврӣ тугмаи навсозиро пахш кунед.'),
      el('p','','Дар бахши «Фанҳо» шумораи маводҳои ҳар фанро мебинед. Маводҳои писандида дар ҳамин дастгоҳ қайд мешаванд.'),
      btn('primary','Фаҳмо',close));
  }
  function blocked(text='Пайвасти интернетро санҷед'){
    ready=false;close();$('main').hidden=true;
    $('connection').hidden=false;$('retry').hidden=false;
    $('statusIcon').className='ico i-WifiOff';$('statusText').textContent=text;
    $('results').replaceChildren();$('toast').hidden=true;
  }
  function show(result){
    const prev=data;
    data=result;
    if(!data.grades.some(g=>g.grade===grade)){grade=5;reset();}
    if(subject&&!list().some(r=>r.subject===subject))subject='';
    if(kind&&!list().some(r=>r.kind===kind))kind='';
    if(format&&!list().some(r=>r.ext===format))format='';
    if(prev!==data&&$('sheet').open)close();
    $('connection').hidden=true;$('main').hidden=false;ready=true;render();
  }
  function valid(result){
    return !!result&&result.schema===1&&Array.isArray(result.grades)&&result.grades.length>0&&result.grades.length<=7&&
      result.grades.every((g,i)=>g.grade===5+i&&Array.isArray(g.subjects)&&Array.isArray(g.extra)&&
      Array.isArray(g.items)&&g.items.every(item=>['id','title','kind','ext','subject','excerpt'].every(k=>
        typeof item[k]==='string')&&Number.isFinite(item.bytes)));
  }
  async function get(path,controller){
    const response=await fetch(path,{cache:'no-store',signal:controller.signal,credentials:'omit'});
    if(!response.ok)throw Error('HTTP '+response.status);
    return response;
  }
  async function sync(manual=false){
    if(demo||loading)return;
    if(navigator.onLine===false){blocked();return;}
    loading=true;$('sync').classList.add('busy');$('sync').disabled=true;$('retry').disabled=true;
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
      clearTimeout(timer);loading=false;$('sync').disabled=false;$('retry').disabled=false;$('sync').classList.remove('busy');
    }
  }
  $('close').onclick=close;
  $('sheet').addEventListener('click',e=>{if(e.target===$('sheet'))close();});
  document.querySelectorAll('nav button').forEach(b=>{b.onclick=()=>selectTab(b.dataset.tab);});
  $('brand').onclick=()=>selectTab('all');
  $('about').onclick=about;
  $('sync').onclick=$('retry').onclick=()=>sync(true);
  $('filters').onclick=showFilters;
  $('grade').onchange=()=>{grade=Number($('grade').value);reset();render();};
  $('more').onclick=()=>{limit+=30;render();};
  $('query').oninput=()=>{limit=30;render();};
  $('query').onkeydown=e=>{if(e.key==='Enter')e.currentTarget.blur();};
  $('clear').onclick=()=>{$('query').value='';limit=30;render();$('query').focus();};
  if(demo){
    $('sync').hidden=true;
    if(valid(demo))show(demo);else blocked('Нусхаи санҷишӣ хонда нашуд.');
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
