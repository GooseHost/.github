/* 作品集页面：独立数据文件 data/repos.js（window.GOOSEHOST_REPOS）由每日 Action 生成 */
(function () {
let REPOS = Array.isArray(window.GOOSEHOST_REPOS) ? window.GOOSEHOST_REPOS : [];
const enc = s => encodeURIComponent(s);
const state = { query:'', lang:'', sort:'stars' };
const app = document.getElementById('app');

const esc = s => String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon = n => '<span class="ms">'+n+'</span>';
const fmtDate = d => d ? new Date(d).toLocaleDateString('zh-CN') : '—';
const fmtSize = n => !n ? '0 B' : n < 1024 ? n + ' B' : n < 1048576 ? (n/1024).toFixed(1) + ' KB' : (n/1048576).toFixed(1) + ' MB';

/* ---------- routing ---------- */
function route(){
  const hash = decodeURIComponent(location.hash.replace(/^#/,'')) || '/';
  const m = hash.match(/^\/w\/(.+)$/);
  window.scrollTo(0,0);
  document.querySelectorAll('.nav a').forEach(a=>a.classList.toggle('active', a.getAttribute('href')==='#/'));
  if(m) renderDetail(decodeURIComponent(m[1]));
  else renderList();
}

/* ---------- list view ---------- */
function filtered(){
  let list = REPOS.slice();
  const q = state.query.trim().toLowerCase();
  if(q) list = list.filter(r => (r.full_name+' '+(r.description||'')).toLowerCase().includes(q));
  if(state.lang) list = list.filter(r => r.language===state.lang);
  if(state.sort==='stars') list.sort((a,b)=>b.stargazers_count-a.stargazers_count);
  else if(state.sort==='updated') list.sort((a,b)=>new Date(b.updated_at)-new Date(a.updated_at));
  else if(state.sort==='name') list.sort((a,b)=>a.full_name.localeCompare(b.full_name));
  return list;
}

const LANG_COLORS = {JavaScript:'#f1e05a',TypeScript:'#3178c6',Python:'#3572A5',HTML:'#e34c26',Go:'#00ADD8',CSS:'#563d7c',Shell:'#89e051',C:'#555555',Java:'#b07219',Vue:'#41b883'};
/* 每位成员一个随机但固定的颜色（按用户名哈希取色，深浅主题下均为浅底深字） */
const OWNER_COLORS = [
  ['#FFE0E0','#8B0000'],['#DCEBFF','#00356B'],['#D9F7E4','#005A2B'],['#FFF0CC','#7A4B00'],
  ['#EFDCFF','#4B0082'],['#D6F5F5','#005C5C'],['#FFE1EC','#8B1A4A'],['#ECEFD6','#556B00'],
  ['#FFE8D6','#8A3B00'],['#E0E0FF','#2B2B7A']
];
const ownerColor = name => {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) | 0;
  const [bg, fg] = OWNER_COLORS[Math.abs(h) % OWNER_COLORS.length];
  return `background:${bg};color:${fg}`;
};

function renderList(){
  const langs = [...new Set(REPOS.map(r=>r.language).filter(Boolean))].sort();
  const list = filtered();
  const stars = REPOS.reduce((s,r)=>s+(r.stargazers_count||0),0);
  app.innerHTML = `
  <div class="route">
    <div class="hero-head">
      <div class="kicker">Open Source Works</div>
      <h1>我们的全部作品</h1>
      <p>我们在 GitHub 上的每一个仓库，都是一件作品。点开看看我们都做了些什么。</p>
      <div class="counts">
        <span><b>${REPOS.length}</b>个仓库</span>
        <span><b>${stars}</b>Stars</span>
        <span><b>${langs.length}</b>种语言</span>
      </div>
    </div>
    <div class="toolbar">
      <label class="search"><span class="ms">search</span><input id="q" type="search" placeholder="搜索作品名称或描述…" value="${esc(state.query)}" /></label>
      <select id="lang" aria-label="语言筛选"><option value="">全部语言</option>${langs.map(l=>`<option value="${esc(l)}" ${state.lang===l?'selected':''}>${esc(l)}</option>`).join('')}</select>
      <select id="sort" aria-label="排序"><option value="stars" ${state.sort==='stars'?'selected':''}>按 Stars</option><option value="updated" ${state.sort==='updated'?'selected':''}>最近更新</option><option value="name" ${state.sort==='name'?'selected':''}>按名称</option></select>
    </div>
    <div id="grid" class="grid">${list.length?list.map((r,i)=>cardHTML(r,i)).join(''):`<div class="empty"><span class="ms">search_off</span>没有匹配的作品</div>`}</div>
  </div>`;

  document.getElementById('q').addEventListener('input',e=>{state.query=e.target.value;refreshGrid();});
  document.getElementById('lang').addEventListener('change',e=>{state.lang=e.target.value;refreshGrid();});
  document.getElementById('sort').addEventListener('change',e=>{state.sort=e.target.value;refreshGrid();});
  bindSpotlight();
}
function cardHTML(r,i){
  const owner = r.full_name.split('/')[0];
  const lang = r.language||'';
  return `<a class="card" href="#/w/${enc(r.full_name)}" style="animation-delay:${Math.min(i*65,520)}ms;animation-duration:${380+(i%4)*110}ms">
    <div class="card-top"><span class="owner-pill" style="${ownerColor(owner)}">${esc(owner)}</span>${lang?`<span style="font-size:12px;color:var(--on-surface-variant)"><i class="lang-dot" style="background:${LANG_COLORS[lang]||'#8A9C90'}"></i>${esc(lang)}</span>`:''}</div>
    <h3>${esc(r.name||r.full_name.split('/')[1])}</h3>
    <p>${esc(r.description||'暂无描述')}</p>
    <div class="card-meta">
      <span><span class="ms">star</span>${r.stargazers_count||0}</span>
      <span><span class="ms">call_split</span>${r.forks_count||0}</span>
      <span><span class="ms">schedule</span>${fmtDate(r.updated_at)}</span>
    </div>
  </a>`;
}
function refreshGrid(){
  const list=filtered();
  const grid=document.getElementById('grid');
  grid.innerHTML=list.length?list.map((r,i)=>cardHTML(r,i)).join(''):`<div class="empty"><span class="ms">search_off</span>没有匹配的作品</div>`;
  bindSpotlight();
}
function bindSpotlight(){
  document.querySelectorAll('.card').forEach(c=>c.addEventListener('pointermove',e=>{
    const b=c.getBoundingClientRect();
    c.style.setProperty('--mx',(e.clientX-b.left)+'px');
    c.style.setProperty('--my',(e.clientY-b.top)+'px');
  }));
}

/* ---------- detail view ---------- */
function renderDetail(fullName){
  const r = REPOS.find(x=>x.full_name.toLowerCase()===fullName.toLowerCase());
  if(!r){ app.innerHTML=`<div class="route"><a class="detail-back" href="#/">← 返回作品列表</a><div class="empty"><span class="ms">error</span>未找到该作品</div></div>`; return; }
  const lang=r.language||'';
  app.innerHTML = `<div class="route">
    <a class="detail-back" href="#/"><span class="ms">arrow_back</span>返回作品列表</a>
    <div class="detail-head">
      <div class="detail-icon"><span class="ms">${r.fork?'fork_right':'folder_open'}</span></div>
      <div><h1>${esc(r.full_name)}</h1><div class="desc">${esc(r.description||'这个仓库还没有填写描述。')}</div></div>
    </div>
    <div class="detail-stats">
      <div class="ds"><b>${r.stargazers_count||0}</b><span>Stars</span></div>
      <div class="ds"><b>${r.forks_count||0}</b><span>Forks</span></div>
      <div class="ds"><b>${r.open_issues_count||0}</b><span>Issues</span></div>
      <div class="ds"><b>${lang?esc(lang):'—'}</b><span>主要语言</span></div>
      <div class="ds"><b>${fmtDate(r.created_at)}</b><span>创建于</span></div>
      <div class="ds"><b>${fmtDate(r.updated_at)}</b><span>更新于</span></div>
    </div>
    ${(r.topics&&r.topics.length)?`<div class="topic-row">${r.topics.map(t=>`<span class="topic">${esc(t)}</span>`).join('')}</div>`:''}
    <div class="detail-actions">
      <a class="btn btn--filled" href="${esc(r.html_url)}" target="_blank" rel="noopener"><span class="ms">open_in_new</span>打开 GitHub 仓库</a>
      ${r.homepage?`<a class="btn btn--outlined" href="${esc(r.homepage)}" target="_blank" rel="noopener"><span class="ms">public</span>访问项目主页</a>`:''}
    </div>
    ${releasesHTML(r.releases || [])}
    <h2 class="section-title"><span class="ms">description</span>README</h2>
    <div class="readme" id="readme">${r.readme ? md2html(r.readme) : `<p style="color:var(--on-surface-variant)">这个仓库没有 README。</p>`}</div>
  </div>`;
}

function releasesHTML(releases){
  if(!releases.length) return '';
  return `<h2 class="section-title"><span class="ms">new_releases</span>Releases <span class="count-pill">${releases.length}</span></h2>
  <div class="release-list">${releases.map(rel => {
    const assets = Array.isArray(rel.assets) ? rel.assets : [];
    return `<details class="release"${rel === releases[0] ? ' open' : ''}>
      <summary class="release-head">
        <div class="release-title">
          <span class="ms">${rel.prerelease ? 'bolt' : 'tag'}</span>
          <b>${esc(rel.name || rel.tag_name)}</b>
          <span class="release-tag">${esc(rel.tag_name)}</span>
          ${rel.prerelease ? '<span class="release-pre">预发布</span>' : ''}
        </div>
        <div class="release-meta">${fmtDate(rel.published_at)} · ${assets.length} 个文件</div>
      </summary>
      <div class="release-body">
        ${rel.body ? `<div class="release-notes">${md2html(rel.body)}</div>` : ''}
        ${assets.length ? `<div class="asset-list">${assets.map(a => `
          <a class="asset" href="${esc(a.browser_download_url)}" target="_blank" rel="noopener">
            <span class="ms">download</span>
            <span class="asset-name">${esc(a.label ? `${a.label} — ${a.name}` : a.name)}</span>
            <span class="asset-size">${fmtSize(a.size)}</span>
          </a>`).join('')}</div>` : '<p class="asset-empty">此版本没有附加文件</p>'}
        <a class="release-link" href="${esc(rel.html_url)}" target="_blank" rel="noopener"><span class="ms">open_in_new</span>在 GitHub 查看此 Release</a>
      </div>
    </details>`;
  }).join('')}</div>`;
}

addEventListener('hashchange', route);
route();
})();
