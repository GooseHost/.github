/* 首页：渲染产品卡片、入场动画、光标光晕与导航高亮 */
(function () {
  const root = document.documentElement;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* 产品卡片由 data/products.js 提供，与页面结构分离 */
  const products = Array.isArray(window.GOOSEHOST_PRODUCTS) ? window.GOOSEHOST_PRODUCTS : [];
  const grid = document.getElementById('productGrid');
  if (grid) {
    grid.innerHTML = products.map(p => `
      <article class="product reveal${p.featured ? ' featured' : ''}">
        <div class="product-top">
          <div class="product-icon">${p.icon && /^[^/]+\.(png|jpe?g|svg|webp)$/i.test(p.icon)
            ? `<img src="${esc(p.icon)}" alt="${esc(p.name)} 图标" />`
            : `<span class="ms">${esc(p.icon || 'folder_open')}</span>`}</div>
          <h3>${esc(p.name)}</h3>
          ${p.badge ? `<span class="badge">${esc(p.badge)}</span>` : ''}
        </div>
        <p>${esc(p.description)}</p>
        <div class="product-tags">${(p.tags || []).map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>
        <a href="${esc(p.linkUrl)}" target="_blank" rel="noopener" class="product-link">${esc(p.linkLabel)} <span class="ms">arrow_forward</span></a>
      </article>`).join('');
    const stat = document.getElementById('statProducts');
    if (stat) stat.setAttribute('data-count', products.length);
  }

  /* reveal + count-up */
  function countUp(el) {
    const to = +el.dataset.count, from = +(el.dataset.from || 0), suf = el.dataset.suffix || '';
    let s = null;
    const dur = 1400;
    const step = t => {
      if (!s) s = t;
      const p = Math.min((t - s) / dur, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(from + (to - from) * eased) + suf;
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) {
      e.target.classList.add('in');
      if (e.target.classList.contains('stats')) e.target.querySelectorAll('[data-count]').forEach(countUp);
      io.unobserve(e.target);
    }
  }), { threshold: .12 });
  document.querySelectorAll('.reveal').forEach(el => {
    const siblings = [...el.parentElement.children].filter(c => c.classList.contains('reveal'));
    const idx = siblings.indexOf(el);
    el.style.transitionDelay = Math.min(idx * 70, 420) + 'ms';
    el.style.transitionDuration = (520 + (idx % 3) * 130) + 'ms';
    io.observe(el);
  });

  /* hero 视差 */
  window.addEventListener('scroll', () => root.style.setProperty('--hy', (window.scrollY * .12) + 'px'), { passive: true });

  /* card cursor spotlight */
  document.querySelectorAll('.product').forEach(c => c.addEventListener('pointermove', e => {
    const box = c.getBoundingClientRect();
    c.style.setProperty('--mx', (e.clientX - box.left) + 'px');
    c.style.setProperty('--my', (e.clientY - box.top) + 'px');
  }));

  /* active nav section */
  const navLinks = [...document.querySelectorAll('.nav a')];
  const secObs = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) navLinks.forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + e.target.id));
  }), { rootMargin: '-64px 0px -55% 0px', threshold: 0 });
  document.querySelectorAll('main section[id]').forEach(s => secObs.observe(s));
})();
