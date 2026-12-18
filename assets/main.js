(() => {
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = t => 1 - Math.pow(1 - t, 3);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- ① HERO ---------- */
  const hero = document.getElementById('hero');
  const frame = hero.querySelector('.hero-frame');
  const img = hero.querySelector('.hero-img');
  const product = hero.querySelector('.hero-product');
  const title = hero.querySelector('.hero-title');
  const badges = hero.querySelector('.hero-badges');
  const para = hero.querySelector('.hero-para');
  const IMG_W = 5120, IMG_H = 2064, IMG_RATIO = IMG_W / IMG_H;
  const CROP = { x: 1760, y: 240, w: 1460, h: 1520 }; // 去背筆電在原圖中的位置

  // 把官網原文拆成字，捲動時一個字一個字亮起
  const words = (() => {
    const parts = para.textContent.trim().split(/\s+/);
    para.textContent = '';
    return parts.map((w, i) => {
      const s = document.createElement('span');
      s.className = 'w';
      s.textContent = w;
      para.append(s);
      if (i < parts.length - 1) para.append(' ');
      return s;
    });
  })();

  // 捲動距離用「幾個螢幕高」計算
  const BG_OUT = [0.2, 1.1];     // 背景淡掉、只剩產品
  const RING_IN = [1.1, 1.8];    // 6 支短影片圓環展開（之後自己轉）
  const RING_OUT = [3.3, 3.9];   // 圓環收起
  const PARA = [3.6, 5.2];       // 官網原文一段，逐字亮起

  const orbs = [...hero.querySelectorAll('.orb')];
  const caption = hero.querySelector('.orbit-caption');
  const caps = [...hero.querySelectorAll('.orb-cap')];
  const orbVids = orbs.map(o => o.querySelector('video'));
  let activeCap = -1, front = -1;
  const ring = { ri: 0, vw: innerWidth, vh: innerHeight, mobile: false };
  const prog = (sv, [s0, s1]) => clamp((sv - s0) / (s1 - s0));

  function renderHero() {
    const vw = innerWidth, vh = innerHeight;
    const sv = Math.max(0, -hero.getBoundingClientRect().top) / vh;
    const mobile = vw < 900;

    // 1. 背景照片（官網原圖）
    const iw = mobile ? Math.max(vw, vh * 0.62 * IMG_RATIO) : Math.max(vw * 1.3, vh * 0.78 * IMG_RATIO), ih = iw / IMG_RATIO;
    // 寬又矮的螢幕：照片往下推，讓標題有位置、不壓到產品
    const th0 = title.offsetHeight, k0 = iw / IMG_W;
    const push = clamp((vh * 0.05 + th0 + 36) - (vh - ih + 270 * k0), 0, ih * 0.3);
    const il = (vw - iw) / 2, it = vh - ih + push;
    img.style.width = iw + 'px';
    img.style.left = il + 'px';
    img.style.transform = `translateY(${push}px)`;
    const a = ease(prog(sv, BG_OUT));
    frame.style.opacity = 1 - a;

    // 2. 去背筆電：一開始和背景照片完全重疊，背景淡掉後移到畫面中央
    const k = iw / IMG_W;
    const x0 = il + CROP.x * k, y0 = it + CROP.y * k, w0 = CROP.w * k;
    // 文字出現時，產品縮小往上，讓出下方空間
    const pp = ease(prog(sv, [RING_OUT[0] + 0.2, PARA[0] + 0.3]));
    const ph = (mobile ? Math.min(vw * 0.92 * CROP.h / CROP.w, vh * 0.5) : vh * 0.58) * lerp(1, 0.8, pp);
    const w1 = ph * CROP.w / CROP.h;
    const x1 = vw / 2 - w1 * 0.493,   // 兩台＋鍵盤（圖中 x 50~1390）置中
      y1 = vh * lerp(0.4, mobile ? 0.28 : 0.3, pp) - ph * 0.4;
    const W = lerp(w0, w1, a);
    product.style.width = W + 'px';
    product.style.transform = `translate(${lerp(x0, x1, a)}px, ${lerp(y0, y1, a)}px)`;

    // 3. 標題、標章淡出
    const t = clamp(sv / 0.5);
    title.style.opacity = 1 - t;
    // 標題不壓到產品：放不下就往上移，再不夠就縮小
    const room = y0 + 30 * k - 36;           // 產品最上緣（筆電螢幕頂）再留 36px
    const minTop = vh * 0.04;
    const top = Math.max(minTop, Math.min(vh * 0.11, room - th0));
    const sc = Math.min(1, (room - top) / th0);
    title.style.top = top + 'px';
    title.style.transform = `translateY(${-t * 60}px) scale(${sc})`;
    badges.style.opacity = 1 - t;
    badges.style.transform = `translateY(${t * 30}px)`;

    // 4. 圓環
    const ri = ease(prog(sv, RING_IN)) * (1 - ease(prog(sv, RING_OUT)));
    Object.assign(ring, { ri, vw, vh, mobile });
    renderOrbit();

    // 5. 官網原文一段
    para.style.top = (y1 + ph * 0.84) + 'px';
    para.style.opacity = prog(sv, [PARA[0], PARA[0] + 0.35]);
    const lit = reduce ? words.length : Math.ceil(prog(sv, [PARA[0] + 0.15, PARA[1]]) * words.length);
    words.forEach((w, i) => w.classList.toggle('on', i < lit));
  }

  /* 立體圓環：6 支短影片排成一圈，自己慢慢轉（Andrew Redeem 的轉法） */
  const n = orbs.length;
  let spin = 0, last = performance.now(), hover = false, drag = null;

  function renderOrbit() {
    const { ri, vw, vh, mobile } = ring;
    const cx = vw / 2, cy = vh * 0.4;
    const R = vw * (mobile ? 0.4 : 0.33) * lerp(0.35, 1, ri);
    const P = mobile ? 900 : 1600;                      // 透視距離
    const tilt = (mobile ? 16 : 20) * Math.PI / 180;    // 由上往下看的角度
    const tw = mobile ? vw * 0.2 : Math.min(vw * 0.095, vh * 0.15, 140);
    const th = tw;
    let best = -1, bestZ = -2;
    orbs.forEach((o, i) => {
      const a = spin + i * Math.PI * 2 / n;
      const z = Math.cos(a), sx = Math.sin(a);
      const s = P / (P - R * z * Math.cos(tilt));
      const x = cx + R * sx * s - tw / 2;
      const y = cy + R * z * Math.sin(tilt) * s - th / 2;
      // 前半圈面向外、後半圈翻面朝內，像圓筒的內側
      const face = (z >= 0 ? a : a + Math.PI) * 180 / Math.PI;
      o.style.setProperty('--tw', tw + 'px');
      o.style.transform = `translate(${x}px, ${y}px) scale(${s}) perspective(${P}px) rotateX(${-tilt * 90 / Math.PI}deg) rotateY(${face}deg)`;
      o.style.opacity = ri * (0.55 + 0.45 * (z + 1) / 2);
      o.style.zIndex = z > -0.15 ? 4 : 1;
      o.tabIndex = ri > 0.5 ? 0 : -1;
      if (z > bestZ) { bestZ = z; best = i; }
    });
    caption.style.opacity = ri;
    const capIdx = ri > 0.3 ? best : -1;
    if (capIdx !== activeCap) {
      caps.forEach((c, i) => c.classList.toggle('is-active', i === capIdx));
      orbs.forEach((o, i) => o.classList.toggle('is-front', i === capIdx));
      activeCap = capIdx;
    }
    // 只播最前面那支，其他停在封面
    const want = ri > 0.05 ? capIdx : -1;
    if (want !== front) {
      if (front >= 0) orbVids[front].pause();
      front = want;
      if (front >= 0) { const v = orbVids[front]; v.preload = 'auto'; v.play().catch(() => {}); }
    }
  }

  // 自己轉：約 40 秒一圈；滑鼠移到縮圖上會停，拖曳可以轉
  const SPEED = Math.PI * 2 / 40;
  function spinOrbit(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (ring.ri > 0.01 && !reduce && !hover && !drag && box.hidden) { spin -= SPEED * dt; renderOrbit(); }
    requestAnimationFrame(spinOrbit);
  }

  const orbit = hero.querySelector('.orbit');
  orbs.forEach(o => {
    o.addEventListener('pointerenter', () => { hover = true; });
    o.addEventListener('pointerleave', () => { hover = false; });
  });
  const pin = hero.querySelector('.hero-pin');
  pin.addEventListener('pointerdown', e => {
    if (ring.ri < 0.5) return;
    drag = { x: e.clientX, spin, moved: false };
  });
  addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (Math.abs(dx) > 4) drag.moved = true;
    spin = drag.spin + dx / (ring.vw * 0.33) ;
    renderOrbit();
  });
  addEventListener('pointerup', () => { setTimeout(() => { drag = null; }, 0); });

  // 點任一格：放大播完整影片（有聲音）
  const box = document.querySelector('.story-box');
  const boxVideo = box.querySelector('.story-video');
  function closeStory() { boxVideo.pause(); box.hidden = true; boxVideo.removeAttribute('src'); boxVideo.load(); }
  orbs.forEach((o, i) => o.addEventListener('click', () => {
    if (drag && drag.moved) return;
    boxVideo.src = orbVids[i].getAttribute('src');
    boxVideo.muted = false;
    box.hidden = false;
    boxVideo.play().catch(() => {});
    box.querySelector('.story-close').focus();
  }));
  box.querySelector('.story-close').addEventListener('click', closeStory);
  box.addEventListener('click', e => { if (e.target === box) closeStory(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !box.hidden) closeStory(); });
  requestAnimationFrame(spinOrbit);

  /* ---------- ② FLOW ---------- */
  const flow = document.getElementById('flow');
  const items = [...flow.querySelectorAll('.flow-item')];
  const bars = [...flow.querySelectorAll('.flow-bars button')];
  const vids = [...flow.querySelectorAll('.flow-media video')];
  let flowIdx = -1, flowVisible = false;


  function setFlow(i) {
    if (i === flowIdx) return;
    flowIdx = i;
    items.forEach((el, k) => el.classList.toggle('is-active', k === i));
    bars.forEach((b, k) => b.setAttribute('aria-selected', k === i));
    vids.forEach((v, k) => {
      v.classList.toggle('is-active', k === i);
      if (k === i && flowVisible) { v.currentTime = 0; v.play().catch(() => {}); }
      else v.pause();
    });
  }

  function renderFlow() {
    const vh = innerHeight;
    const rect = flow.getBoundingClientRect();
    const span = flow.offsetHeight - vh;
    const p = clamp(-rect.top / span);
    const n = items.length;
    setFlow(Math.min(n - 1, Math.floor(p * n)));
    bars.forEach((b, k) => b.firstElementChild.style.setProperty('--fill', clamp(p * n - k)));
  }

  bars.forEach((b, k) => b.addEventListener('click', () => {
    const span = flow.offsetHeight - innerHeight;
    const y = flow.getBoundingClientRect().top + scrollY + span * (k + 0.05) / items.length;
    scrollTo({ top: y, behavior: reduce ? 'auto' : 'smooth' });
  }));

  new IntersectionObserver(([e]) => {
    flowVisible = e.isIntersecting;
    const v = vids[flowIdx];
    if (!v) return;
    if (flowVisible) v.play().catch(() => {}); else v.pause();
  }, { threshold: 0.15 }).observe(flow);

  /* ---------- ③ VISION & SOUND ---------- */
  const imm = document.getElementById('immersive');
  const immCard = imm.querySelector('.imm-card');
  const immImg = imm.querySelector('.imm-img');
  const immHead = imm.querySelector('.imm-head');
  const immSide = imm.querySelector('.imm-side');
  const IMM_W = 5120, IMM_H = 1600, LAP = { x: 0.545, y: 0.55 }; // 照片中筆電（含鍵盤）的中心
  function renderImm() {
    const vw = innerWidth, vh = innerHeight;
    const r = imm.getBoundingClientRect();
    if (r.bottom < 0 || r.top > vh) return;
    const small = vw < 900;
    const p = clamp(-r.top / (imm.offsetHeight - vh));
    const e = reduce ? 1 : ease(clamp((p - 0.12) / 0.45));        // 縮成卡片
    const t = reduce ? 1 : ease(clamp((p - 0.42) / 0.3));         // 文字出現

    // 卡片目標位置（Andrew 的直式卡片）
    const cw = small ? vw * 0.88 : Math.min(vw * 0.42, vh * 0.72);
    const ch = small ? vh * 0.36 : vh * 0.66;
    const cx = vw / 2, cy = small ? vh * 0.47 : vh * 0.53;
    const top = lerp(0, cy - ch / 2, e), bottom = lerp(0, vh - (cy + ch / 2), e);
    const side = lerp(0, (vw - cw) / 2, e), rad = lerp(0, small ? 18 : 24, e);
    immCard.style.clipPath = `inset(${top}px ${side}px ${bottom}px ${side}px round ${rad}px)`;

    // 照片：一開始讓筆電在畫面中間，縮成卡片時筆電剛好在卡片中間
    const k = Math.max(vw / IMM_W, vh / IMM_H);
    const iw = IMM_W * k, ih = IMM_H * k;
    const lx = LAP.x * iw, ly = LAP.y * ih;                     // 筆電在照片裡的位置
    // 卡片裡的照片：縮到整台筆電（寬約佔照片 27%、高約 71%）放得進卡片，但照片一定蓋滿卡片
    const sFit = Math.min(0.95 * cw / (0.27 * iw), 0.9 * ch / (0.71 * ih));
    const sCover = Math.max(ch / ih, cw / iw) * 1.02;
    const s1 = Math.min(1, Math.max(sFit, sCover));
    const cl = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
    // 滿版時：筆電盡量置中，但照片要蓋滿畫面
    const x0 = cl(vw / 2 - lx, vw - iw, 0), y0 = cl(vh / 2 - ly, vh - ih, 0);
    // 卡片時：筆電在卡片中間，但照片要蓋滿卡片
    const L = cx - cw / 2, T = cy - ch / 2;
    const x1 = cl(cx - lx * s1, L + cw - iw * s1, L), y1 = cl(cy - ly * s1, T + ch - ih * s1, T);
    const sc = lerp(1, s1, e);
    immImg.style.width = iw + 'px';
    immImg.style.height = ih + 'px';
    immImg.style.transformOrigin = '0 0';
    immImg.style.transform = `translate(${lerp(x0, x1, e)}px, ${lerp(y0, y1, e)}px) scale(${sc})`;

    immHead.style.opacity = t;
    immHead.style.transform = `translateX(${(1 - t) * -30}px)`;
    immSide.style.opacity = t;
    immSide.style.transform = `translateX(${(1 - t) * 30}px)`;
  }

  /* ---------- loop ---------- */
  let ticking = false;
  function frameLoop() { ticking = false; renderHero(); renderFlow(); renderImm(); }
  function req() { if (!ticking) { ticking = true; requestAnimationFrame(frameLoop); } }
  addEventListener('scroll', req, { passive: true });
  addEventListener('resize', req);
  frameLoop();
})();
