(() => {
  'use strict';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const statusTimers = new WeakMap();
  function status(node, text) {
    if (!node) return;
    clearTimeout(statusTimers.get(node));
    node.textContent = text;
    statusTimers.set(node, setTimeout(() => { node.textContent = ''; }, 2400));
  }
  async function copy(text, node) {
    try {
      await window.cloudscapeCopyText(text);
      status(node, '链接已复制');
    } catch { status(node, '复制失败，请复制地址栏中的链接'); }
  }

  // Native details keeps this menu usable without JavaScript.
  $$('.film-menu').forEach(menu => {
    const summary = $('summary', menu);
    const syncExpanded = () => summary?.setAttribute('aria-expanded', String(menu.open));
    syncExpanded();
    menu.addEventListener('toggle', syncExpanded);
    menu.addEventListener('keydown', event => {
      if (event.key === 'Escape' && menu.open) {
        event.preventDefault(); menu.open = false; summary?.focus();
      }
    });
    document.addEventListener('click', event => { if (!menu.contains(event.target)) menu.open = false; });
    menu.addEventListener('focusout', () => setTimeout(() => {
      if (!menu.contains(document.activeElement)) menu.open = false;
    }, 0));
  });

  const homeCards = $$('.project-entry');
  // Only a deliberate desktop hover may fetch a short, silent preview.
  const previewPointer = matchMedia('(min-width: 761px) and (hover: hover) and (pointer: fine)');
  if (homeCards.length) {
    let activePreview = null, hoverDelay = 0;
    const stopPreview = () => {
      clearTimeout(hoverDelay);
      if (!activePreview) return;
      const {card, clip} = activePreview;
      activePreview = null;
      card.classList.remove('is-previewing');
      clip.pause();
    };
    const observer = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
      if (entries.some(entry => entry.target === activePreview?.card && !entry.isIntersecting)) stopPreview();
    }) : null;
    homeCards.forEach(card => {
      const clip = $('.project-preview', card);
      if (!clip) return;
      observer?.observe(card);
      card.addEventListener('pointerenter', event => {
        if (!previewPointer.matches || reduced.matches || document.hidden || event.pointerType === 'touch') return;
        stopPreview();
        activePreview = {card, clip};
        hoverDelay = setTimeout(() => {
          if (activePreview?.clip !== clip) return;
          if (!clip.hasAttribute('src')) clip.src = clip.dataset.previewSrc;
          else if (clip.readyState >= 1) clip.currentTime = 0;
          clip.play().catch(() => { if (activePreview?.clip === clip) stopPreview(); });
        }, 180);
      });
      card.addEventListener('pointerleave', () => { if (activePreview?.clip === clip) stopPreview(); });
      card.addEventListener('pointerdown', () => { if (activePreview?.clip === clip) stopPreview(); });
      clip.addEventListener('playing', () => {
        if (activePreview?.clip === clip) card.classList.add('is-previewing');
        else clip.pause();
      });
      clip.addEventListener('error', () => { if (activePreview?.clip === clip) stopPreview(); });
    });
    document.addEventListener('visibilitychange', () => { if (document.hidden) stopPreview(); });
    addEventListener('pagehide', stopPreview);
    previewPointer.addEventListener('change', stopPreview);
    reduced.addEventListener('change', stopPreview);
  }
  homeCards.forEach(card => card.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button) return;
    try { sessionStorage.setItem('cloudscape-return', JSON.stringify({id: card.id, y: scrollY, at: Date.now()})); } catch {}
  }));
  if (homeCards.length) {
    const id = new URL(location.href).searchParams.get('return');
    const card = homeCards.find(item => item.id === id);
    if (card) {
      const restore = () => {
        let saved;
        try { saved = JSON.parse(sessionStorage.getItem('cloudscape-return')); } catch {}
        if (saved?.id === id && Date.now() - saved.at < 30 * 60 * 1000 && Number.isFinite(saved.y))
          scrollTo({top: saved.y, behavior: 'instant'});
        else card.scrollIntoView({block: 'center', behavior: 'instant'});
        card.focus({preventScroll: true});
        window.ScrollTrigger?.refresh();
      };
      restore();
      if (document.readyState !== 'complete') addEventListener('load', () => requestAnimationFrame(restore), {once: true});
    }
  }

  const cards = $$('.chapter .work-card');
  const viewer = $('#lightbox');
  if (cards.length && viewer) {
    const works = cards.map(card => {
      const image = $('img', card);
      // Cards carry a small copy for the filmstrip; the viewer always opens the full image.
      return {src: card.dataset.full || image.getAttribute('src'), thumb: card.dataset.thumb || image.getAttribute('src'),
        srcset: image.getAttribute('srcset') || '', alt: image.alt, width: Number(image.getAttribute('width')), height: Number(image.getAttribute('height')),
        title: $('.work-meta strong', card).textContent.trim(), tag: $('.work-meta small', card).textContent.trim(),
        description: $('.work-description', card).textContent.trim()};
    });
    const image = $('#lightbox-image');
    const media = $('.lightbox-media');
    const zoom = $('[data-image-zoom]');
    const strip = $('.viewer-filmstrip');
    const overview = $('.gallery-overview');
    const gallery = $('#project-gallery');
    let index = 0, opener = null, pushed = false, dragging = null;
    const pad = value => String(value).padStart(2, '0');
    const sceneFromUrl = () => {
      const value = new URL(location.href).searchParams.get('scene');
      if (!value || !/^\d{1,2}$/.test(value)) return null;
      const n = Number(value);
      return n >= 1 && n <= works.length ? n - 1 : null;
    };
    function sceneUrl(n) {
      const url = new URL(location.href);
      url.searchParams.set('scene', n + 1);
      url.searchParams.delete('return');
      return url;
    }
    function setZoom(enabled, rx = 0.5, ry = 0.5) {
      const work = works[index];
      media.classList.toggle('is-zoomed', enabled);
      zoom.setAttribute('aria-pressed', String(enabled));
      $('span', zoom).textContent = enabled ? '适应屏幕' : '实际像素';
      if (enabled) {
        if (work) {
          image.removeAttribute('srcset');
          image.removeAttribute('sizes');
          image.src = work.src;
        }
        requestAnimationFrame(() => {
          media.scrollLeft = Math.max(0, rx * media.scrollWidth - media.clientWidth / 2);
          media.scrollTop = Math.max(0, ry * media.scrollHeight - media.clientHeight / 2);
        });
      } else {
        media.scrollLeft = 0; media.scrollTop = 0;
      }
    }
    function update(n, updateUrl = true) {
      index = (n + works.length) % works.length;
      const work = works[index];
      setZoom(false);
      if (work.srcset) {
        image.sizes = '100vw';
        image.srcset = work.srcset;
      } else {
        image.removeAttribute('srcset');
        image.removeAttribute('sizes');
      }
      image.src = work.src; image.alt = work.alt;
      image.width = work.width; image.height = work.height;
      media.style.setProperty('--viewer-ratio', String(work.width / work.height));
      media.style.setProperty('--image-width', `${work.width}px`);
      media.style.setProperty('--image-height', `${work.height}px`);
      $('#lightbox-title').textContent = work.title;
      $('#lightbox-tag').textContent = work.tag;
      $('#lightbox-description').textContent = work.description;
      $('#lightbox-count').textContent = `${pad(index + 1)} / ${pad(works.length)}`;
      $$('.viewer-thumb', strip).forEach((thumb, i) => thumb.setAttribute('aria-current', String(i === index)));
      if (updateUrl && viewer.open) history.replaceState(history.state, '', sceneUrl(index));
      if (viewer.open) $$('.viewer-thumb', strip)[index]?.scrollIntoView({block: 'nearest', inline: 'nearest', behavior: 'instant'});
      const nextWork = works[(index + 1) % works.length];
      const next = new Image();
      if (nextWork.srcset) { next.sizes = '100vw'; next.srcset = nextWork.srcset; }
      next.src = nextWork.src;
    }
    function open(n, trigger, fromUrl = false) {
      opener = trigger || cards[n];
      update(n, false);
      if (!viewer.open) {
        if (!fromUrl) {
          history.pushState({...history.state, cloudscapeScene: true}, '', sceneUrl(n)); pushed = true;
        }
        viewer.showModal(); document.documentElement.classList.add('has-viewer');
        $('[data-close]', viewer).focus({preventScroll: true});
      }
      if (!reduced.matches) viewer.animate([{opacity: 0}, {opacity: 1}], {duration: 180, easing: 'ease-out'});
    }
    function closeUi() {
      if (!viewer.open) return;
      viewer.close(); document.documentElement.classList.remove('has-viewer'); setZoom(false);
      opener?.focus({preventScroll: true});
    }
    function close() {
      if (!viewer.open) return;
      if (pushed && history.state?.cloudscapeScene) { pushed = false; history.back(); }
      else {
        const url = new URL(location.href); url.searchParams.delete('scene');
        history.replaceState(history.state, '', url); closeUi();
      }
    }
    works.forEach((work, i) => {
      const thumb = document.createElement('button');
      thumb.type = 'button'; thumb.className = 'viewer-thumb';
      thumb.setAttribute('aria-label', `${pad(i + 1)} ${work.title}`);
      const picture = document.createElement('img'); picture.src = work.thumb; picture.alt = ''; picture.loading = 'lazy';
      picture.decoding = 'async'; picture.width = 100; picture.height = 66; thumb.append(picture);
      thumb.addEventListener('click', () => update(i)); strip.append(thumb);
      const tile = document.createElement('button'); tile.type = 'button'; tile.className = 'overview-tile';
      tile.setAttribute('aria-label', `查看场景 ${pad(i + 1)}：${work.title}`);
      const tileImage = picture.cloneNode(); tileImage.width = work.width; tileImage.height = work.height;
      if (work.srcset) {
        tileImage.srcset = work.srcset;
        tileImage.sizes = '(max-width: 680px) 50vw, (max-width: 900px) 33vw, 25vw';
      }
      const caption = document.createElement('span');
      const number = document.createElement('small'); number.textContent = pad(i + 1);
      const name = document.createElement('strong'); name.textContent = work.title;
      caption.append(number, name); tile.append(tileImage, caption);
      tile.addEventListener('click', () => open(i, tile)); overview.append(tile);
    });
    const modes = $$('[data-gallery-mode]');
    function setMode(mode) {
      const isOverview = mode === 'overview';
      gallery.dataset.galleryView = isOverview ? 'overview' : 'chapters';
      overview.hidden = !isOverview;
      modes.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.galleryMode === gallery.dataset.galleryView)));
      window.ScrollTrigger?.refresh();
    }
    modes.forEach(button => button.addEventListener('click', () => setMode(button.dataset.galleryMode)));
    cards.forEach((card, i) => { card.addEventListener('click', () => open(i, card)); card.disabled = false; });
    $('[data-close]', viewer).addEventListener('click', close);
    $('[data-previous]', viewer).addEventListener('click', () => update(index - 1));
    $('[data-next]', viewer).addEventListener('click', () => update(index + 1));
    zoom.addEventListener('click', () => setZoom(!media.classList.contains('is-zoomed')));
    $('[data-image-share]', viewer).addEventListener('click', () => copy(sceneUrl(index).href, $('.viewer-status', viewer)));
    viewer.addEventListener('cancel', event => { event.preventDefault(); close(); });
    viewer.addEventListener('click', event => { if (event.target === viewer) close(); });
    viewer.addEventListener('close', () => document.documentElement.classList.remove('has-viewer'));
    addEventListener('keydown', event => {
      if (!viewer.open || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        if (media.classList.contains('is-zoomed') && document.activeElement === media) return;
        event.preventDefault(); update(index + (event.key === 'ArrowRight' ? 1 : -1));
      }
    });
    media.addEventListener('pointerdown', event => {
      if (event.pointerType === 'touch' || !media.classList.contains('is-zoomed') || event.button) return;
      dragging = {x: event.clientX, y: event.clientY, left: media.scrollLeft, top: media.scrollTop};
      media.setPointerCapture(event.pointerId); media.classList.add('is-dragging');
    });
    media.addEventListener('pointermove', event => {
      if (!dragging) return;
      media.scrollLeft = dragging.left - event.clientX + dragging.x;
      media.scrollTop = dragging.top - event.clientY + dragging.y;
    });
    const endDrag = () => { dragging = null; media.classList.remove('is-dragging'); };
    media.addEventListener('pointerup', endDrag); media.addEventListener('pointercancel', endDrag);
    media.addEventListener('dblclick', event => {
      if (media.classList.contains('is-zoomed')) {
        setZoom(false);
        return;
      }
      const work = works[index];
      const rect = media.getBoundingClientRect();
      const boxRatio = rect.width / Math.max(1, rect.height);
      const imgRatio = work.width / Math.max(1, work.height);
      const renderW = imgRatio > boxRatio ? rect.width : rect.height * imgRatio;
      const renderH = imgRatio > boxRatio ? rect.width / imgRatio : rect.height;
      const offsetX = (rect.width - renderW) / 2;
      const offsetY = (rect.height - renderH) / 2;
      const rx = Math.min(1, Math.max(0, (event.clientX - rect.left - offsetX) / Math.max(1, renderW)));
      const ry = Math.min(1, Math.max(0, (event.clientY - rect.top - offsetY) / Math.max(1, renderH)));
      setZoom(true, rx, ry);
    });
    let swipe = null;
    media.addEventListener('touchstart', event => {
      if (media.classList.contains('is-zoomed') || event.touches.length !== 1) { swipe = null; return; }
      const t = event.touches[0];
      swipe = { x: t.clientX, y: t.clientY, at: Date.now() };
    }, { passive: true });
    media.addEventListener('touchend', event => {
      if (!swipe || media.classList.contains('is-zoomed') || event.changedTouches.length !== 1) return;
      const t = event.changedTouches[0];
      const dx = t.clientX - swipe.x;
      const dy = t.clientY - swipe.y;
      const dt = Date.now() - swipe.at;
      swipe = null;
      if (dt < 600 && Math.abs(dx) >= 48 && Math.abs(dy) < Math.abs(dx) * 0.65) {
        update(index + (dx < 0 ? 1 : -1));
      }
    }, { passive: true });
    addEventListener('popstate', () => {
      const scene = sceneFromUrl();
      if (scene === null) closeUi(); else open(scene, cards[scene], true);
    });
    const initial = sceneFromUrl();
    if (initial !== null) requestAnimationFrame(() => {
      cards[initial].scrollIntoView({block: 'center', behavior: 'instant'}); open(initial, cards[initial], true);
    });
    setMode('chapters');
    modes.forEach(button => { button.disabled = false; });
  }

  const video = $('.motion-frame video');
  if (video) {
    const frames = $$('[data-seek]');
    const message = $('.reel-status');
    const stamp = seconds => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
    const requested = new URL(location.href).searchParams.get('t');
    let pendingTime = requested && /^\d+(\.\d+)?$/.test(requested) ? Number(requested) : null;
    let pendingPlay = false;
    function seek(seconds, play) {
      if (video.readyState < 1) { pendingTime = seconds; pendingPlay = play; video.load(); status(message, '正在载入片段…'); return; }
      video.currentTime = Math.min(Math.max(0, seconds), Math.max(0, video.duration - 0.1));
      if (play) video.play().catch(() => status(message, '已定位，点击播放即可观看'));
      frames.forEach(button => button.classList.toggle('is-active', Number(button.dataset.seek) === seconds));
    }
    video.addEventListener('loadedmetadata', () => {
      if (pendingTime !== null) { seek(pendingTime, pendingPlay); pendingTime = null; pendingPlay = false; }
    });
    if (video.readyState >= 1 && pendingTime !== null) { seek(pendingTime, false); pendingTime = null; }
    frames.forEach(button => button.addEventListener('click', () => {
      const seconds = Number(button.dataset.seek); seek(seconds, true);
      const url = new URL(location.href); url.searchParams.set('t', String(seconds));
      history.replaceState(history.state, '', url);
      const box = video.getBoundingClientRect();
      if (box.top < 88 || box.bottom > innerHeight) video.scrollIntoView({block: 'center', behavior: reduced.matches ? 'instant' : 'smooth'});
    }));
    frames.forEach(button => { button.disabled = false; });
    video.addEventListener('error', () => status(message, '视频暂未加载成功，请刷新后重试'));
    video.addEventListener('timeupdate', () => {
      const time = video.currentTime;
      frames.forEach((button, i) => button.classList.toggle('is-active', time >= Number(button.dataset.seek) && (i === frames.length - 1 || time < Number(frames[i + 1].dataset.seek))));
    });
    // The "playing" badge on the current shot follows the real playback state.
    const reelList = $('.reel-selection');
    const syncPlaying = () => reelList?.classList.toggle('is-playing', !video.paused && !video.ended);
    ['play', 'pause', 'ended'].forEach(type => video.addEventListener(type, syncPlaying));
    document.querySelectorAll('.project-neighbor').forEach(link => link.addEventListener('click', () => video.pause()));
  }
  document.documentElement.dataset.portfolioReady = 'true';
})();
