(function () {
  'use strict';

  const DATA = window.PORTFOLIO;
  if (!DATA) {
    document.documentElement.classList.add('data-unavailable');
    const pre = document.getElementById('preloader');
    if (pre) pre.classList.add('is-hidden');
    return;
  }

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isFinePointer = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  const fieldView = $('#field-view');
  const fieldBody = $('#field-body');
  const fieldTitle = $('#field-title');
  const imageViewer = $('#image-viewer');
  const viewerImage = $('#viewer-image');
  const viewerCaption = $('#viewer-caption');
  const viewerCount = $('#viewer-count');
  const preloader = $('#preloader');
  const menuToggle = $('#menu-toggle');
  const mainNav = $('#main-nav');

  let previousFocus = null;
  let currentImages = [];
  let currentImageIndex = 0;
  let activeField = null;
  let scrollFrame = 0;

  const FIELD_META = {
    posters: { title: 'البوسترات', kicker: 'POSTERS / DIGITAL ART', description: 'مجموعة من البوسترات والأعمال البصرية المختارة، مرتبة لتشاهد تفاصيل كل تصميم بوضوح.' },
    identities: { title: 'الهويات البصرية', kicker: 'BRAND IDENTITIES', description: 'كل هوية لها طابعها ونظامها البصري وتطبيقاتها.' },
    products: { title: 'المنتجات', kicker: 'PRODUCT DESIGN', description: 'أعمال وتصاميم مرتبطة بالمنتجات والعرض التجاري.' },
    other: { title: 'أعمال أخرى', kicker: 'SELECTED EXPERIMENTS', description: 'مساحة للأعمال والتجارب البصرية المتنوعة.' }
  };

  function lockPage(locked) {
    document.body.classList.toggle('is-locked', Boolean(locked));
  }

  function safeImage(src, alt, className) {
    const img = document.createElement('img');
    img.src = src;
    img.alt = alt || '';
    img.loading = 'lazy';
    img.decoding = 'async';
    if (className) img.className = className;
    img.addEventListener('error', () => {
      img.classList.add('image-error');
      img.alt = 'تعذر تحميل الصورة';
      img.removeAttribute('src');
    }, { once: true });
    return img;
  }

  function addPreview(hostId, records, limit) {
    const host = document.getElementById(hostId);
    if (!host) return;
    host.replaceChildren();
    records.slice(0, limit || 4).forEach((record, index) => {
      const frame = document.createElement('span');
      frame.className = 'choice-thumb';
      if (record.aspect) frame.style.aspectRatio = String(record.aspect);
      const img = safeImage(record.thumb || record.src, record.title || '', '');
      if (index === 0) img.fetchPriority = 'low';
      frame.appendChild(img);
      host.appendChild(frame);
    });
  }

  function renderPreviews() {
    const posters = DATA.works.posters;
    const products = DATA.works.products;
    const other = DATA.works.other;
    const identities = DATA.brands;
    const picks = DATA.previews;

    addPreview('poster-preview', picks.posters.map(i => posters[i]).filter(Boolean).map(w => ({ thumb: w.thumb, title: w.t, aspect: w.ar })), 4);
    addPreview('identity-preview', identities.slice(0, 4).map(b => ({ thumb: b.logoThumb, title: b.name, aspect: b.logoAspect })), 4);
    addPreview('product-preview', picks.products.map(i => products[i]).filter(Boolean).map(w => ({ thumb: w.thumb, title: w.t, aspect: w.ar })), 4);
    addPreview('other-preview', picks.other.map(i => other[i]).filter(Boolean).map(w => ({ thumb: w.thumb, title: w.t, aspect: w.ar })), 4);

    const counts = [
      ['poster-count', DATA.counts.posters + ' عملاً في المعرض'],
      ['identity-count', DATA.counts.identities + ' مشاريع في المعرض'],
      ['product-count', DATA.counts.products + ' منتجات في المجال'],
      ['other-count', DATA.counts.other + ' عملاً في المجال']
    ];
    counts.forEach(([id, value]) => { const el = document.getElementById(id); if (el) el.textContent = value; });
  }

  function makeWorkTile(work, index, list) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'work-tile' + (activeField === 'posters' ? ' poster-tile' : '');
    button.setAttribute('aria-label', 'عرض ' + work.t);

    const art = document.createElement('span');
    art.className = 'work-tile-art';
    art.style.setProperty('--work-ar', String(work.ar || 1));
    art.appendChild(safeImage(work.imgs[0], work.t));

    const caption = document.createElement('span');
    caption.className = 'work-tile-caption';
    const title = document.createElement('b');
    title.textContent = work.t;
    const type = document.createElement('small');
    type.textContent = work.g || '';
    const arrow = document.createElement('i');
    arrow.setAttribute('aria-hidden', 'true');
    arrow.textContent = '↗';
    caption.append(title, type, arrow);
    button.append(art, caption);
    button.addEventListener('click', () => {
      const images = list.map(item => ({ src: item.imgs[0], title: item.t, description: item.g || '' }));
      openImageViewer(images, index);
    });
    return button;
  }

  function makeBrandCard(brand, index) {
    const article = document.createElement('article');
    article.className = 'brand-card';
    article.style.setProperty('--brand-bg', brand.background);
    article.style.setProperty('--brand-fg', brand.foreground);
    article.style.setProperty('--brand-accent', brand.accent);

    const top = document.createElement('div');
    top.className = 'brand-card-top';
    const logoButton = document.createElement('button');
    logoButton.type = 'button';
    logoButton.className = 'brand-logo-frame';
    logoButton.style.setProperty('--logo-ar', String(brand.logoAspect || 1));
    logoButton.setAttribute('aria-label', 'تكبير شعار ' + brand.name);
    logoButton.appendChild(safeImage(brand.logo, 'الشعار الرئيسي لهوية ' + brand.name));
    const brandImages = [
      { src: brand.logo, title: brand.name + ' — الشعار الرئيسي', description: 'الهوية البصرية' },
      ...brand.apps.map((app, i) => ({ src: app.src, title: brand.name + ' — تطبيق ' + (i + 1), description: 'تطبيقات الهوية البصرية' }))
    ];
    logoButton.addEventListener('click', () => openImageViewer(brandImages, 0));

    const title = document.createElement('div');
    title.className = 'brand-card-title';
    const meta = document.createElement('div');
    meta.className = 'brand-card-meta';
    const leftMeta = document.createElement('span'); leftMeta.textContent = 'BRAND IDENTITY';
    const rightMeta = document.createElement('span'); rightMeta.textContent = String(index + 1).padStart(2, '0') + ' / ' + String(DATA.brands.length).padStart(2, '0');
    meta.append(leftMeta, rightMeta);
    const subtitle = document.createElement('p'); subtitle.textContent = brand.subtitle || 'هوية بصرية';
    const heading = document.createElement('h3'); heading.textContent = brand.name;
    heading.dir = /[\u0600-\u06FF]/.test(brand.name) ? 'rtl' : 'ltr';
    const desc = document.createElement('span'); desc.className = 'brand-card-desc'; desc.textContent = brand.description || '';
    title.append(meta, subtitle, heading, desc);
    top.append(logoButton, title);

    const foot = document.createElement('div'); foot.className = 'brand-card-foot';
    const palette = document.createElement('div'); palette.className = 'brand-palette';
    const paletteLabel = document.createElement('span'); paletteLabel.textContent = 'COLOR SYSTEM';
    const swatches = document.createElement('div');
    (brand.palette || []).forEach(color => {
      const swatch = document.createElement('i');
      swatch.style.setProperty('--swatch', color);
      swatch.title = color;
      swatches.appendChild(swatch);
    });
    palette.append(paletteLabel, swatches);
    const markLabel = document.createElement('span'); markLabel.className = 'brand-mark-label';
    markLabel.innerHTML = 'PRIMARY MARK <b>↗</b>';
    foot.append(palette, markLabel);

    article.append(top, foot);
    if (brand.apps.length) {
      const applications = document.createElement('div'); applications.className = 'brand-applications';
      const appsHead = document.createElement('div'); appsHead.className = 'brand-apps-head';
      const label = document.createElement('span'); label.textContent = 'VISUAL APPLICATIONS';
      const count = document.createElement('span'); count.textContent = String(brand.apps.length).padStart(2, '0') + ' تطبيقات مختارة';
      appsHead.append(label, count);
      const grid = document.createElement('div'); grid.className = 'brand-apps-grid';
      brand.apps.forEach((app, appIndex) => {
        const figure = document.createElement('button');
        figure.type = 'button'; figure.className = 'brand-app';
        figure.style.setProperty('--app-ar', String(app.aspect || 1));
        if (app.aspect >= 1.75) figure.classList.add('wide');
        figure.setAttribute('aria-label', 'تكبير تطبيق من هوية ' + brand.name);
        figure.appendChild(safeImage(app.src, app.label));
        figure.addEventListener('click', () => openImageViewer(brandImages, appIndex + 1));
        grid.appendChild(figure);
      });
      applications.append(appsHead, grid);
      article.appendChild(applications);
    } else {
      const note = document.createElement('div'); note.className = 'brand-no-apps';
      note.textContent = 'الشعار الأساسي — لا توجد تطبيقات إضافية ضمن الأعمال المعروضة.';
      article.appendChild(note);
    }
    return article;
  }

  function openField(kind, trigger) {
    const meta = FIELD_META[kind];
    if (!meta || !fieldView || !fieldBody) return;
    previousFocus = trigger || document.activeElement;
    activeField = kind;
    fieldTitle.textContent = meta.title;
    fieldBody.replaceChildren();
    fieldBody.className = 'field-body ' + (kind === 'identities' ? 'identities' : 'works-grid ' + kind);

    const index = document.createElement('div');
    index.className = kind === 'identities' ? 'brand-index' : 'work-index';
    const indexCopy = document.createElement('div');
    const kicker = document.createElement('span'); kicker.className = kind === 'identities' ? 'brand-index-kicker' : 'work-kicker'; kicker.textContent = meta.kicker;
    const description = document.createElement('p'); description.textContent = meta.description;
    indexCopy.append(kicker, description);
    const total = document.createElement('span');
    total.className = 'work-total';
    total.textContent = kind === 'identities' ? String(DATA.brands.length).padStart(2, '0') + ' هويات' : String(DATA.works[kind].length).padStart(2, '0') + ' أعمال';
    index.append(indexCopy, total);
    fieldBody.appendChild(index);

    if (kind === 'identities') {
      const list = document.createElement('div'); list.className = 'brand-showcase';
      DATA.brands.forEach((brand, i) => list.appendChild(makeBrandCard(brand, i)));
      fieldBody.appendChild(list);
    } else {
      const grid = document.createElement('div'); grid.className = 'work-mosaic' + (kind === 'posters' ? ' posters' : kind === 'products' ? ' products' : '');
      DATA.works[kind].forEach((work, i, list) => grid.appendChild(makeWorkTile(work, i, list)));
      fieldBody.appendChild(grid);
    }

    fieldView.classList.add('is-open');
    fieldView.setAttribute('aria-hidden', 'false');
    lockPage(true);
    $('#field-close').focus();
    fieldBody.scrollTop = 0;
  }

  function closeField() {
    if (!fieldView.classList.contains('is-open')) return;
    fieldView.classList.remove('is-open');
    fieldView.setAttribute('aria-hidden', 'true');
    activeField = null;
    if (!imageViewer.classList.contains('is-open')) lockPage(false);
    if (previousFocus && typeof previousFocus.focus === 'function') previousFocus.focus();
  }

  function openImageViewer(images, index) {
    if (!images || !images.length) return;
    currentImages = images;
    currentImageIndex = Math.max(0, Math.min(index || 0, images.length - 1));
    renderViewerImage();
    imageViewer.classList.add('is-open');
    imageViewer.setAttribute('aria-hidden', 'false');
    lockPage(true);
    $('#viewer-close').focus();
  }

  function renderViewerImage() {
    const item = currentImages[currentImageIndex];
    if (!item) return;
    viewerImage.classList.remove('is-loaded');
    viewerImage.alt = item.title || 'صورة من الأعمال';
    viewerImage.onload = () => viewerImage.classList.add('is-loaded');
    viewerImage.onerror = () => { viewerCaption.textContent = (item.title || '') + ' — تعذر تحميل الصورة'; };
    viewerImage.src = item.src;
    viewerCaption.textContent = item.title || '';
    viewerCount.textContent = currentImages.length > 1 ? String(currentImageIndex + 1).padStart(2, '0') + ' / ' + String(currentImages.length).padStart(2, '0') : '';
    const multi = currentImages.length > 1;
    $('#viewer-prev').hidden = !multi;
    $('#viewer-next').hidden = !multi;
  }

  function stepViewer(direction) {
    if (currentImages.length < 2) return;
    currentImageIndex = (currentImageIndex + direction + currentImages.length) % currentImages.length;
    renderViewerImage();
  }

  function closeImageViewer() {
    if (!imageViewer.classList.contains('is-open')) return;
    imageViewer.classList.remove('is-open');
    imageViewer.setAttribute('aria-hidden', 'true');
    viewerImage.removeAttribute('src');
    if (!fieldView.classList.contains('is-open')) lockPage(false);
    const closeButton = $('#field-close');
    if (fieldView.classList.contains('is-open') && closeButton) closeButton.focus();
  }

  function trapFocus(container, event) {
    const focusable = $$('button:not([disabled]):not([hidden]), a[href], [tabindex]:not([tabindex="-1"])', container)
      .filter(el => el.getAttribute('aria-hidden') !== 'true' && el.getClientRects().length);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault(); last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault(); first.focus();
    }
  }

  function setMenu(open) {
    if (!menuToggle || !mainNav) return;
    menuToggle.setAttribute('aria-expanded', String(open));
    menuToggle.setAttribute('aria-label', open ? 'إغلاق القائمة' : 'فتح القائمة');
    mainNav.classList.toggle('is-open', open);
  }

  function updateScrollEffects() {
    scrollFrame = 0;
    const header = $('#site-header');
    if (header) header.classList.toggle('is-scrolled', window.scrollY > 24);
    const hero = $('.hero');
    const world = $('#corridor-world');
    const content = $('#hero-content');
    if (hero && world) {
      const rect = hero.getBoundingClientRect();
      const range = Math.max(1, hero.offsetHeight - window.innerHeight);
      const progress = Math.max(0, Math.min(1, -rect.top / range));
      const travel = progress * (window.innerWidth < 700 ? 850 : 1250);
      const turn = (progress - .5) * 2.4;
      world.style.transform = 'translate3d(0,0,' + travel.toFixed(1) + 'px) rotateY(' + turn.toFixed(2) + 'deg)';
      if (content) content.style.opacity = String(Math.max(0, 1 - progress * 2.3));
    }
  }

  function requestScrollUpdate() {
    if (scrollFrame) return;
    scrollFrame = window.requestAnimationFrame(updateScrollEffects);
  }

  function setupReveals() {
    const revealItems = $$('.reveal');
    if (reduceMotion || !('IntersectionObserver' in window)) {
      revealItems.forEach(el => el.classList.add('is-visible'));
      return;
    }
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -30px 0px' });
    revealItems.forEach(el => observer.observe(el));
  }

  function setupCounters() {
    const counters = $$('[data-count]');
    if (!counters.length) return;
    const animate = el => {
      if (el.dataset.done) return;
      el.dataset.done = '1';
      const target = Number(el.dataset.count || 0);
      const prefix = el.dataset.prefix || '';
      if (reduceMotion || !('requestAnimationFrame' in window)) {
        el.textContent = prefix + target;
        return;
      }
      const start = performance.now();
      const duration = 900;
      function frame(now) {
        const t = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        el.textContent = prefix + Math.round(target * eased);
        if (t < 1) window.requestAnimationFrame(frame);
      }
      window.requestAnimationFrame(frame);
    };
    if (!('IntersectionObserver' in window)) { counters.forEach(animate); return; }
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      animate(entry.target);
      observer.unobserve(entry.target);
    }), { threshold: .6 });
    counters.forEach(el => observer.observe(el));
  }

  function setupCursor() {
    if (!isFinePointer) return;
    const cursor = $('#custom-cursor');
    if (!cursor) return;
    window.addEventListener('pointermove', event => {
      cursor.style.transform = 'translate3d(' + event.clientX + 'px,' + event.clientY + 'px,0)';
      cursor.classList.add('is-active');
    }, { passive: true });
    document.addEventListener('pointerover', event => {
      if (event.target.closest('a,button')) cursor.classList.add('is-large');
      else cursor.classList.remove('is-large');
    }, { passive: true });
    document.addEventListener('pointerout', event => {
      if (!event.relatedTarget) cursor.classList.remove('is-active');
    }, { passive: true });
  }

  // Category cards and the identity shortcut in the navigation.
  document.addEventListener('click', event => {
    const trigger = event.target.closest('[data-open-field]');
    if (!trigger) return;
    event.preventDefault();
    const kind = trigger.getAttribute('data-open-field');
    setMenu(false);
    openField(kind, trigger);
  });

  $('#field-close').addEventListener('click', closeField);
  $('#viewer-close').addEventListener('click', closeImageViewer);
  $('#viewer-prev').addEventListener('click', () => stepViewer(-1));
  $('#viewer-next').addEventListener('click', () => stepViewer(1));
  imageViewer.addEventListener('click', event => { if (event.target === imageViewer) closeImageViewer(); });
  menuToggle.addEventListener('click', () => setMenu(menuToggle.getAttribute('aria-expanded') !== 'true'));
  $$('#main-nav a:not([data-open-field])').forEach(link => link.addEventListener('click', () => setMenu(false)));

  document.addEventListener('keydown', event => {
    if (event.key === 'Tab' && imageViewer.classList.contains('is-open')) { trapFocus(imageViewer, event); return; }
    if (event.key === 'Tab' && fieldView.classList.contains('is-open')) { trapFocus(fieldView, event); return; }
    if (imageViewer.classList.contains('is-open')) {
      if (event.key === 'Escape') closeImageViewer();
      if (event.key === 'ArrowLeft') stepViewer(1);
      if (event.key === 'ArrowRight') stepViewer(-1);
      return;
    }
    if (fieldView.classList.contains('is-open') && event.key === 'Escape') closeField();
    if (menuToggle && menuToggle.getAttribute('aria-expanded') === 'true' && event.key === 'Escape') {
      setMenu(false); menuToggle.focus();
    }
  });

  // The intro animation has a strict time limit and never waits for remote fonts or images.
  function dismissPreloader() {
    if (preloader) preloader.classList.add('is-hidden');
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => window.setTimeout(dismissPreloader, 450), { once: true });
  } else {
    window.setTimeout(dismissPreloader, 450);
  }
  window.setTimeout(dismissPreloader, 2600);

  renderPreviews();
  setupReveals();
  setupCounters();
  setupCursor();
  window.addEventListener('scroll', requestScrollUpdate, { passive: true });
  window.addEventListener('resize', requestScrollUpdate, { passive: true });
  updateScrollEffects();
})();
