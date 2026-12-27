// Injected at document start. Hides short-form video and sponsored content.
// These sites change their markup often: the selectors below are the part to tune.
(() => {
  const host = window.__csHost || location.hostname; // __csHost: test hook
  const site = /(^|\.)youtube\.com$/.test(host) ? 'youtube'
    : /(^|\.)instagram\.com$/.test(host) ? 'instagram'
    : /(^|\.)facebook\.com$/.test(host) ? 'facebook' : null;
  if (!site) return;

  const blocked = {
    youtube: /^\/shorts(\/|$)/,
    instagram: /^\/(reels?|[^/]+\/reels?)(\/|$)/,
    facebook: /^\/(reels?|watch\/reels?)(\/|$)/,
  }[site];
  const isBlocked = (url) => {
    try { return blocked.test(new URL(url, location.href).pathname); } catch { return false; }
  };

  // ---------- Block navigation into reels / shorts ----------
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href]');
    if (a && isBlocked(a.href)) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  for (const name of ['pushState', 'replaceState']) {
    const original = history[name];
    history[name] = function (state, title, url) {
      if (url && isBlocked(url)) return; // in-app navigation: swallow it
      return original.apply(this, arguments);
    };
  }
  const bounce = () => { if (isBlocked(location.href)) location.replace('/'); };
  addEventListener('popstate', bounce);
  bounce();

  // ---------- YouTube video ads: remove them from player data ----------
  if (site === 'youtube') {
    const strip = (data) => {
      for (const obj of [data, data?.playerResponse]) {
        if (obj && typeof obj === 'object') {
          delete obj.adPlacements; delete obj.playerAds; delete obj.adSlots;
        }
      }
      return data;
    };
    const parse = JSON.parse;
    JSON.parse = function () { return strip(parse.apply(this, arguments)); };
    const json = Response.prototype.json;
    Response.prototype.json = function () { return json.apply(this, arguments).then(strip); };
    let initial;
    Object.defineProperty(window, 'ytInitialPlayerResponse', {
      configurable: true,
      get: () => initial,
      set: (v) => { initial = strip(v); },
    });
  }

  // ---------- Instagram: remove unwanted items from the feed data ----------
  // Instagram only keeps nearby posts loaded and reserves blank space for the rest, so
  // hiding posts after they are drawn breaks scrolling. Drop them before it sees them.
  if (site === 'instagram') {
    const FEED = 'xdt_api__v1__feed__timeline__connection';
    // Only what Instagram itself marks as AI. CAMERA_CAPTURE labels a real photo.
    const isAI = (media) => !!media && (!!media.user?.is_ai_user ||
      [media, ...(media.carousel_media || [])].some((m) =>
        m.ai_label_info && m.ai_label_info.gen_ai_detection_method !== 'CAMERA_CAPTURE'));
    const wanted = ({ node }) => !isAI(node?.media) && !node?.ad && !node?.explore_story && !node?.suggested_users &&
      node?.media?.product_type !== 'clips'; // clips = reels
    const prune = (obj, depth) => {
      if (!obj || typeof obj !== 'object' || depth > 14) return;
      for (const key in obj) {
        if (key === FEED && Array.isArray(obj[key]?.edges)) obj[key].edges = obj[key].edges.filter(wanted);
        else prune(obj[key], depth + 1);
      }
    };
    const parse = JSON.parse;
    JSON.parse = function (text) {
      const data = parse.apply(this, arguments);
      if (typeof text === 'string' && text.includes(FEED)) prune(data, 0);
      return data;
    };
  }

  // ---------- Static CSS ----------
  const css = {
    youtube: `
      ytm-reel-shelf-renderer, ytm-shorts-lockup-view-model, ytm-shorts-lockup-view-model-v2,
      grid-shelf-view-model:has(a[href^="/shorts"]),
      ytm-rich-section-renderer:has(a[href^="/shorts"]),
      ytm-rich-item-renderer:has(a[href^="/shorts"]),
      ytm-video-with-context-renderer:has(a[href^="/shorts"]),
      ytm-pivot-bar-item-renderer:has(.pivot-shorts),
      ytm-rich-item-renderer:has(ad-slot-renderer),
      ytm-item-section-renderer:has(> lazy-list > ad-slot-renderer),
      ad-slot-renderer, ytm-promoted-sparkles-web-renderer, ytm-promoted-video-renderer,
      ytm-companion-ad-renderer, ytm-statement-banner-renderer,
      ytm-related-chip-cloud-renderer`, // All / Related / For you: covers like + share
    instagram: `a[href="/reels/"]`,
    facebook: `a[href^="/reel"], [aria-label^="Reels"], [aria-label^="reels"]`,
  }[site];
  const style = document.createElement('style');
  style.textContent = `${css} { display: none !important; }
    [data-cs-hidden] { display: none !important; }`;

  // ---------- Feed scanning (needs to read text) ----------
  // Private-use glyphs are Facebook's inline icons; strip them before matching.
  const clean = (s) => s.replace(/[\p{Co}\u200B-\u200F]/gu, '').trim();
  const hasLabel = (root, pattern) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const text = clean(walker.currentNode.nodeValue);
      if (text && pattern.test(text)) return true;
    }
    return false;
  };
  const rules = {
    instagram: {
      posts: 'article', // backup only: the feed data is filtered above
      hide: (post) => hasLabel(post.querySelector('header') || post, /^(Sponsored|Ad)$/),
    },
    facebook: {
      posts: '[data-tracking-duration-id], [role="article"], [data-pagelet^="FeedUnit"]',
      hide: (post) =>
        hasLabel(post, /^(Ad|Sponsored|Reels|Reels and short videos)(\s*·.*)?$/) ||
        !!post.querySelector('a[href*="/reel/"]'),
    },
  }[site];

  // Facebook swaps its bottom navigation for an "Open app" banner. Hide the banner and
  // add a bar that presses the site's own (top) tabs. Reels is deliberately left out.
  // [tab name, label, path, icon outline on a 24x24 grid]
  const tabs = [
    ['Home', 'Home', /^\/(home\.php)?$/, 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1Z'],
    ['Friends', 'Friends', /^\/friends/, 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM2 21c0-4 3-7 7-7s7 3 7 7ZM16 3.5a4 4 0 0 1 0 7M18 14.5c2.500 1 4 3.500 4 6.500'],
    ['Messages', 'Messages', /^\/messages/, 'M12 3C7 3 3 6.700 3 11.500c0 2.500 1 4.500 3 6V21l3-1.700c1 .300 2 .400 3 .400 5 0 9-3.500 9-8.200S17 3 12 3ZM7.500 14l3-4 3 2 3-3'],
    ['Notifications', 'Notifications', /^\/notifications/, 'M6 9a6 6 0 0 1 12 0c0 5 2 7 2 8H4c0-1 2-3 2-8ZM10 20a2 2 0 0 0 4 0'],
    ['Marketplace', 'Marketplace', /^\/marketplace/, 'M4 4h16l1 5a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0ZM5 12v8h14v-8M10 20v-5h4v5'],
  ];
  const barCSS = `
    #cs-bar { position: fixed; left: 0; right: 0; bottom: 0; z-index: 2147483647; display: flex;
      background: #fff; color: #65676b; border-top: 1px solid #ced0d4; }
    #cs-bar button { flex: 1; min-width: 0; position: relative; display: flex; flex-direction: column;
      align-items: center; gap: 2px; padding: 7px 0 5px; border: 0; background: none; color: inherit;
      font: 500 10px/1.2 -apple-system; -webkit-tap-highlight-color: transparent; }
    #cs-bar button[aria-current] { color: #0866ff; }
    #cs-bar svg { width: 26px; height: 26px; fill: none; stroke: currentColor; stroke-width: 1.8;
      stroke-linecap: round; stroke-linejoin: round; }
    #cs-bar b { position: absolute; top: 3px; left: calc(50% + 4px); min-width: 16px; padding: 0 4px;
      box-sizing: border-box; border-radius: 8px; background: #e41e3f; color: #fff;
      font: 600 11px/16px -apple-system; }
    #cs-bar b:empty { display: none; }
    @media (prefers-color-scheme: dark) {
      #cs-bar { background: #242526; color: #b0b3b8; border-color: #3e4042; }
      #cs-bar button[aria-current] { color: #2d88ff; }
    }`;

  let bar;
  const facebookBar = () => {
    for (const banner of document.querySelectorAll('.fixed-container.bottom')) {
      banner.toggleAttribute('data-cs-hidden', hasLabel(banner, /^Open app$/));
    }
    const find = (name) => document.querySelector(`[role="tablist"] [aria-label^="${name}"]`);
    if (!bar) {
      bar = document.createElement('nav');
      bar.id = 'cs-bar';
      for (const [name, label, , outline] of tabs) {
        const button = document.createElement('button');
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        const path = document.createElementNS(svg.namespaceURI, 'path');
        path.setAttribute('d', outline);
        svg.appendChild(path);
        button.append(svg, label, document.createElement('b'));
        button.addEventListener('click', () => find(name)?.click());
        bar.appendChild(button);
      }
      style.textContent += barCSS;
    }
    // Only write on change: every DOM write here triggers another scan.
    tabs.forEach(([name, , current], i) => {
      const button = bar.children[i];
      const count = find(name)?.getAttribute('aria-label').match(/([\d,]+)\+? new/)?.[1].replace(/,/g, '');
      const badge = !count ? '' : count > 99 ? '99+' : count;
      if (button.lastChild.textContent !== badge) button.lastChild.textContent = badge;
      if (current.test(location.pathname)) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
    const show = !!find('Marketplace');
    if (show && !bar.isConnected) document.documentElement.appendChild(bar);
    if (!show && bar.isConnected) bar.remove();
  };

  // Feeds recycle DOM nodes, so every scan both hides and un-hides.
  const scan = () => {
    if (!style.isConnected) document.documentElement?.appendChild(style);
    if (rules) {
      for (const post of document.querySelectorAll(rules.posts)) {
        post.toggleAttribute('data-cs-hidden', rules.hide(post));
      }
    }
    if (site === 'facebook') facebookBar();
    // Fallback if an ad still reaches the YouTube player: skip to its end.
    if (site === 'youtube') {
      const video = document.querySelector('.ad-showing video');
      if (video && isFinite(video.duration)) video.currentTime = video.duration;
      document.querySelector('.ytp-ad-skip-button, .ytp-skip-ad-button')?.click();
    }
  };

  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    setTimeout(() => { queued = false; scan(); }, 100);
  }).observe(document, { childList: true, subtree: true, characterData: true,
                         attributes: true, attributeFilter: ['class', 'href'] });
  scan();
})();
