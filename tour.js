// Only the hosted fictional tour uses this read-only adapter.
const role = new URLSearchParams(location.search).get('view') || document.documentElement.dataset.view;
const reply = (data, status=200) => new Response(JSON.stringify(data), {
  status, headers:{'Content-Type':'application/json'}
});
const links = {
  subjects:'subject_id', classes:'class_id', teachers:'teacher_id', exams:'exam_id',
  students:'student_id', fee_structures:'fee_structure_id', expense_heads:'expense_head_id'
};

function reader(tables) {
  const indexes = new Map(Object.keys(links).map(name => [name,
    new Map((tables[name] || []).map(row => [row.id,row]))]));
  function expand(row, fields) {
    const out = {...row};
    const pattern = /(?:(\w+):)?(\w+)(!inner)?\s*\(/g;
    for (let item; (item = pattern.exec(fields));) {
      const [,alias,name,inner] = item;
      let end = pattern.lastIndex, level = 1;
      while (level && end < fields.length) {
        if (fields[end] === '(') level++;
        if (fields[end] === ')') level--;
        end++;
      }
      const related = indexes.get(name)?.get(row[links[name]]);
      out[alias || name] = related ? expand(related,fields.slice(pattern.lastIndex,end-1)) : null;
      if (inner && !out[alias || name]) return null;
      pattern.lastIndex = end;
    }
    return out;
  }
  const value = (row,key) => key.split('.').reduce((v,k) => v?.[k], row);
  function matches(row,[key,op,filter]) {
    const actual = value(row,key);
    switch (op) {
      case 'eq': case 'is': return actual === filter;
      case 'neq': return actual != null && actual !== filter;
      case 'gte': return actual != null && actual >= filter;
      case 'lte': return actual != null && actual <= filter;
      case 'in': return filter.includes(actual);
      case 'ilike': {
        const term = filter.toLowerCase();
        const words = String(actual ?? '').toLowerCase();
        const target = term.replace(/^%|%$/g,'');
        if (!term.startsWith('%')) return term.endsWith('%') ? words.startsWith(target) : words === target;
        return term.endsWith('%') ? words.includes(target) : words.endsWith(target);
      }
      default: return false;
    }
  }
  return (table,{fields='*', filters=[], order=[], single, limit, head, count}) => {
    let rows = tables[table] ?? [];
    if (fields.includes('(')) rows = rows.map(row => expand(row,fields)).filter(Boolean);
    rows = rows.filter(row => filters.every(filter => matches(row,filter)));
    if (head) return {data:null,count:rows.length};
    if (order.length) rows.sort((left,right) => {
      for (const {key,ascending=true,nullsFirst=!ascending} of order) {
        const a = value(left,key), b = value(right,key);
        if (a === b) continue;
        if (a == null || b == null) return (a == null) === nullsFirst ? -1 : 1;
        return (a < b ? -1 : 1) * (ascending ? 1 : -1);
      }
      return 0;
    });
    if (limit != null) rows = rows.slice(0,limit);
    return {data:single ? rows[0] ?? null : rows, count: count ? rows.length : undefined};
  };
}

async function openTour() {
  const heading = document.querySelector('h1');
  heading.textContent = 'Opening the demo…';
  const response = await fetch('./sample/'+role+'.json');
  if (!response.ok) throw Error('Sample unavailable');
  const {pages,tables} = await response.json();
  const select = reader(tables);
  const original = window.fetch.bind(window);
  const back = document.createElement('a');
  back.href = './';
  back.id = 'switch-view';
  const label = 'Read-only demo  ·  Switch view';
  back.textContent = label;
  const warn = () => {
    back.textContent = 'Saving is disabled  ·  Switch view';
    setTimeout(() => { back.textContent = label; },3500);
  };
  window.fetch = async (input, options={}) => {
    const url = new URL(input instanceof Request ? input.url : input,location.href);
    const method = options.method ?? 'GET';
    if (url.origin === location.origin && url.pathname.startsWith('/api/')) {
      const path = url.pathname.slice(5);
      if (method === 'GET' && Object.prototype.hasOwnProperty.call(pages,path)) return reply(pages[path]);
      if (path === 'auth/logout') {
        location.replace('./');
        return reply({success:true});
      }
      if (method === 'POST' && /^records\/[a-z_]+$/.test(path)) {
        const params = JSON.parse(options.body);
        if ((params.action ?? 'select') === 'select') return reply(select(path.slice(8),params));
      }
    } else if (['GET','HEAD'].includes(method)) return original(input,options);
    warn();
    return reply({error:'This demo is read-only. Changes cannot be saved.'},403);
  };
  const style = document.createElement('style');
  style.textContent = '#switch-view{position:fixed;right:14px;bottom:14px;z-index:99999;background:#13355f;color:white;border:1px solid #e4cb8b;border-radius:24px;font:600 14px/1.25 system-ui;padding:11px 17px;text-decoration:none;box-shadow:0 4px 14px #1233}@media print{#switch-view{display:none!important}.principal-page .report-date::after{content:" / Fictional demo data";font-weight:600}}@media screen{body{padding-bottom:65px}}';
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = './assets/index-WHWCOSvw.css';
  await new Promise((resolve,reject) => {
    css.onload = resolve;
    css.onerror = reject;
    document.head.append(css);
  });
  document.getElementById('chooser').remove();
  document.head.append(style);
  const root = document.createElement('div');
  root.id = 'root';
  document.body.replaceChildren(root,back);
  const checkPage = () => {
    if (/^#\/(auth|staff-login)(?:[/?]|$)/.test(location.hash)) location.replace('./');
  };
  if (!location.hash) history.replaceState(null,'',role === 'home' ? '#/' : '#/dashboard');
  checkPage();
  window.addEventListener('hashchange',checkPage);
  for (const method of ['pushState','replaceState']) {
    const change = history[method];
    history[method] = function (...args) {
      change.apply(this,args);
      checkPage();
    };
  }
  const prevent = event => {
    event.preventDefault();
    event.stopImmediatePropagation();
    warn();
  };
  document.addEventListener('submit',prevent,true);
  document.addEventListener('click',event => {
    if (event.target.closest('input[type="file"]')) prevent(event);
  },true);
  await import('./assets/index-BKvXjNm-.js');
}

if (['principal','admin','teacher','student','parent','home'].includes(role)) {
  openTour().catch(() => {
    const link = document.createElement('a');
    link.href = './';
    link.textContent = 'The demo could not load. Return to the school portal and try again.';
    link.style.cssText = 'display:block;margin:10vh auto;max-width:35rem;font:18px/1.6 system-ui;padding:20px';
    document.body.replaceChildren(link);
  });
}
