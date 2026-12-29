// Injected at document start, by the iPhone app and by the Firefox extension.
// Hides short-form video and sponsored content.
// These sites change their markup often: the selectors below are the part to tune.
(() => {
  const host = window.__csHost || location.hostname; // __csHost: test hook
  const site = /(^|\.)youtube\.com$/.test(host) ? 'youtube'
    : /(^|\.)instagram\.com$/.test(host) ? 'instagram'
    : /(^|\.)facebook\.com$/.test(host) ? 'facebook' : null;
  if (!site) return;

  // ---------- Personal block lists ----------
  // Kept in the git-ignored blocked-*.txt files; whatever loads this script fills them in here.
  const LISTS = /*LISTS*/{};
  const list = (name) => (LISTS[name] || '').split('\n')
    .map((line) => line.replace(/#.*/, '').trim().toLowerCase()).filter(Boolean);
  const words = list('marketplace').map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  // Whole words only, so "car" would leave "carpet" alone. An empty list matches nothing.
  const MARKETPLACE_BLOCKED = words.length ? new RegExp(`\\b(${words.join('|')})\\b`, 'i') : /(?!)/;
  const INSTAGRAM_BLOCKED = list('instagram');

  // www.facebook.com on a computer is a different page from the phone's.
  const desktopFB = site === 'facebook' && host === 'www.facebook.com' && !/Mobile/.test(navigator.userAgent);

  const blocked = {
    youtube: /^\/shorts(\/|$)/,
    instagram: /^\/(reels?|[^/]+\/reels?)(\/|$)/,
    facebook: /^\/(reels?|watch\/reels?)(\/|$)/,
  }[site];
  const isBlocked = (url) => {
    try {
      const path = new URL(url, location.href).pathname;
      return blocked.test(path) ||
        (site === 'instagram' && INSTAGRAM_BLOCKED.includes(path.split('/')[1].toLowerCase()));
    } catch { return false; }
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

  // ---------- Instagram: home is the "Following" feed ----------
  // The default feed can be nothing but ads and suggestions, which leaves it empty once filtered.
  if (location.hostname === 'www.instagram.com') {
    const FOLLOWING = '/?variant=following';
    if (location.pathname === '/' && !location.search) location.replace(FOLLOWING);
    document.addEventListener('click', (e) => {
      if (e.target.closest?.('a[href]')?.getAttribute('href') !== '/') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      location.assign(FOLLOWING);
    }, true);
  }

  // Closing a story or leaving Messages goes to the default feed without reloading the page.
  let lastPath = location.pathname;
  const keepFollowing = () => {
    if (location.hostname !== 'www.instagram.com') return;
    const from = lastPath;
    lastPath = location.pathname;
    if (from !== '/' && lastPath === '/' && !location.search) location.replace('/?variant=following');
  };

  // ---------- Instagram: remove unwanted items from the feed data ----------
  // Instagram only keeps nearby posts loaded and reserves blank space for the rest, so
  // hiding posts after they are drawn breaks scrolling. Drop them before it sees them.
  if (site === 'instagram') {
    const FEED = 'xdt_api__v1__feed__timeline__connection';
    // Only what Instagram itself marks as AI. CAMERA_CAPTURE labels a real photo.
    const isAI = (media) => !!media && (!!media.user?.is_ai_user ||
      [media, ...(media.carousel_media || [])].some((m) =>
        m.ai_label_info && m.ai_label_info.gen_ai_detection_method !== 'CAMERA_CAPTURE'));
    // Videos from accounts you follow stay: Instagram types nearly every video as a reel.
    // Unfollowed reels arrive as explore_story, and the Reels feed itself is blocked.
    const isBlockedAccount = (media) => [media?.user, ...(media?.coauthor_producers || [])]
      .some((user) => INSTAGRAM_BLOCKED.includes(user?.username?.toLowerCase()));
    const wanted = ({ node }) => !isBlockedAccount(node?.media) && !isAI(node?.media) && !node?.ad && !node?.explore_story && !node?.suggested_users;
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

  // ---------- Instagram: a stories row on the Following feed, which has none of its own ----------
  let trayRow, trayTime = 0;
  // Stories are opened within the page: loading their address asks "View as …?" first.
  // Opened that way the viewer knows only one person, so we move on to the next ourselves.
  let watching = '', upNext = '';
  const openStory = (username) => {
    watching = username;
    history.pushState({}, '', `/stories/${username}/`);
    dispatchEvent(new PopStateEvent('popstate', { state: {} }));
  };
  if (site === 'instagram') {
    // The viewer calls history.go(-1) when it runs out. A swipe back doesn't.
    const go = history.go;
    history.go = function (delta) {
      if (delta < 0 && watching && location.pathname.startsWith('/stories/')) {
        const names = [...(trayRow?.children || [])].map((link) => link.dataset.user);
        upNext = names[names.indexOf(watching) + 1] || '';
      }
      return go.apply(this, arguments);
    };
    document.addEventListener('click', (e) => { // closing it yourself ends the run
      if (e.target.closest?.('[role="button"], button')?.querySelector('svg[aria-label="Close"]')) watching = '';
    }, true);
    addEventListener('popstate', () => {
      if (location.pathname.startsWith('/stories/')) return;
      const next = watching && upNext;
      watching = upNext = '';
      if (next) setTimeout(() => openStory(next), 50);
    });
  }
  const trayCSS = `
    #cs-stories { display: flex; flex: none; gap: 12px; overflow-x: auto; padding: 10px 12px; scrollbar-width: none; }
    #cs-stories::-webkit-scrollbar { display: none; }
    #cs-stories a { flex: none; width: 68px; color: inherit; text-decoration: none; text-align: center;
      font: 12px/1.3 -apple-system, sans-serif; }
    #cs-stories i { display: block; width: 62px; height: 62px; margin: 0 auto 4px; padding: 3px;
      border-radius: 50%; background: #8886; }
    #cs-stories a[data-unseen] i { background: linear-gradient(45deg, #feda75, #fa7e1e, #d62976, #962fbf); }
    #cs-stories img { display: block; box-sizing: border-box; width: 100%; height: 100%; border-radius: 50%;
      border: 2px solid Canvas; object-fit: cover; }
    #cs-stories span { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }`;
  const fillTray = (entries) => {
    const unseen = (e) => e.latest_reel_media > (e.seen || 0);
    trayRow.replaceChildren(...entries
      .filter((e) => e.user?.username && !e.muted && !INSTAGRAM_BLOCKED.includes(e.user.username.toLowerCase()))
      .sort((a, b) => unseen(b) - unseen(a)) // otherwise Instagram's order
      .map((e) => {
        const link = document.createElement('a');
        link.href = `/stories/${e.user.username}/`;
        link.dataset.user = e.user.username;
        link.addEventListener('click', (click) => { click.preventDefault(); openStory(e.user.username); });
        link.toggleAttribute('data-unseen', unseen(e));
        const ring = document.createElement('i'), img = document.createElement('img');
        const name = document.createElement('span');
        img.src = e.user.profile_pic_url;
        img.alt = '';
        name.textContent = e.user.username;
        ring.appendChild(img);
        link.append(ring, name);
        return link;
      }));
  };
  const loadTray = () => {
    if (Date.now() - trayTime < 60000) return;
    trayTime = Date.now();
    // The same request Instagram's own page makes; the header is its public web app ID.
    fetch('/api/v1/feed/reels_tray/', { headers: { 'X-IG-App-ID': '936619743392459' } })
      .then((response) => response.json())
      .then((data) => fillTray(data.tray || []))
      .catch(() => {}); // no row; a later scan tries again
  };
  const storiesRow = () => {
    const feed = location.pathname === '/' && location.search.includes('variant=following')
      && document.querySelector('article')?.parentElement?.parentElement;
    if (!feed) { trayRow?.remove(); return; }
    if (!trayRow) {
      trayRow = document.createElement('nav');
      trayRow.id = 'cs-stories';
      style.textContent += trayCSS;
    }
    if (feed.previousElementSibling !== trayRow) feed.before(trayRow);
    loadTray();
  };

  // The title bar is hidden, so its create button moves to the gap Reels left in the bottom bar.
  // That button only exists on the Following feed, so from elsewhere we go there first.
  let createButton, createWanted = 0;
  const realCreate = () => document.querySelector('nav:has(a[href="/?variant=home"]) svg[aria-label="Create"]')?.closest('a');
  const createInBar = () => {
    if (createWanted && realCreate()) {
      if (Date.now() - createWanted < 10000) realCreate().click(); // opens the menu; picking from it is a new tap
      createWanted = 0;
    }
    const slot = document.querySelector('a[href="/reels/"]')?.parentElement?.parentElement?.parentElement;
    if (!slot) { createButton?.remove(); return; }
    if (!createButton) {
      createButton = document.createElement('button');
      createButton.id = 'cs-create';
      createButton.setAttribute('aria-label', 'Create');
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      const path = document.createElementNS(svg.namespaceURI, 'path');
      path.setAttribute('d', 'M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4ZM12 8v8M8 12h8');
      svg.appendChild(path);
      createButton.appendChild(svg);
      // Pressed within the tap itself, which iOS requires before it will open the photo picker.
      createButton.addEventListener('click', () => {
        if (realCreate()) { realCreate().click(); return; }
        createWanted = Date.now();
        history.pushState({}, '', '/?variant=following');
        dispatchEvent(new PopStateEvent('popstate', { state: {} }));
      });
      style.textContent += `
        #cs-create { display: flex; align-items: center; justify-content: center; width: 48px; height: 48px;
          padding: 0; border: 0; background: none; color: inherit; -webkit-tap-highlight-color: transparent; }
        #cs-create svg { width: 24px; height: 24px; fill: none; stroke: currentColor; stroke-width: 2;
          stroke-linecap: round; stroke-linejoin: round; }`;
    }
    if (createButton.parentElement !== slot) slot.appendChild(createButton);
  };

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
      ytm-related-chip-cloud-renderer, /* All / Related / For you: covers like + share */

      /* desktop */
      ytd-reel-shelf-renderer, ytd-rich-shelf-renderer[is-shorts],
      ytd-rich-section-renderer:has(a[href^="/shorts"]), ytd-rich-item-renderer:has(a[href^="/shorts"]),
      ytd-video-renderer:has(a[href^="/shorts"]), ytd-compact-video-renderer:has(a[href^="/shorts"]),
      ytd-guide-entry-renderer:has(a[title="Shorts"]), ytd-mini-guide-entry-renderer:has(a[href^="/shorts"]),
      ytd-rich-item-renderer:has(ytd-ad-slot-renderer), ytd-ad-slot-renderer, ytd-in-feed-ad-layout-renderer,
      ytd-promoted-sparkles-web-renderer, ytd-search-pyv-renderer, ytd-companion-slot-renderer,
      ytd-action-companion-ad-renderer, ytd-banner-promo-renderer, #masthead-ad, #player-ads`,
    instagram: `a[href="/reels/"]`,
    facebook: `a[href^="/reel"], a[href^="https://www.facebook.com/reel"], [aria-label^="Reels"], [aria-label^="reels"],
      [role="region"][aria-label="Stories"]`,
  }[site];
  const style = document.createElement('style');
  style.textContent = `${css} { display: none !important; }
    ${site === 'instagram' ? `
    /* The "Following" title bar: invisible rather than removed, because Instagram won't draw the
       create menu for a hidden button. That button sits under our own + so the menu opens there. */
    nav:has(a[href="/?variant=home"]) { position: absolute !important; height: 0 !important; min-height: 0 !important;
      opacity: 0; pointer-events: none; }
    nav a:has(svg[aria-label="Create"]) { position: fixed !important; left: calc(50% - 12px); bottom: 12px; }
    /* Its Post / Story menu: just above the +. */
    div:has(> div > div > [role="dialog"] svg[aria-label="Story"]) { top: auto !important; bottom: 56px !important;
      left: 50% !important; transform: translateX(-50%) !important; }` : ''}
    [data-cs-blank] { visibility: hidden !important; pointer-events: none !important; }
    [data-cs-hidden] { ${site === 'facebook' && !desktopFB
      // Facebook loads more when the last posts scroll into view, which display:none never does.
      ? 'height: 1px !important; min-height: 0 !important; overflow: hidden !important; opacity: 0 !important; pointer-events: none !important;'
      : 'display: none !important;'} }`;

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
  // Desktop Facebook keeps the "Ad" label outside the post: drawn through a long chain of
  // SVG <use> references, or named by aria-labelledby. Follow either to read it.
  const svgText = (node, depth = 0) => {
    const use = node.tagName === 'use' ? node : node.querySelector('use');
    if (!use) return node.textContent.trim();
    const ref = use.getAttribute('xlink:href') || use.getAttribute('href') || '';
    const target = ref.startsWith('#') && depth < 30 && document.getElementById(ref.slice(1));
    return target ? svgText(target, depth + 1) : '';
  };
  const AD = /^(Ad|Sponsored)$/;
  const hasRemoteAd = (post) =>
    [...post.querySelectorAll('use')].some((u) => AD.test(svgText(u))) ||
    [...post.querySelectorAll('[aria-labelledby]')].some((el) => el.getAttribute('aria-labelledby')
      .split(/\s+/).some((id) => AD.test(document.getElementById(id)?.textContent.trim() ?? '')));

  const rules = {
    instagram: {
      posts: 'article', // backup only: the feed data is filtered above
      hide: (post) => hasLabel(post.querySelector('header') || post, /^(Sponsored|Ad)$/),
    },
    facebook: {
      // Desktop: one aria-posinset per feed post ([role=article] there also matches comments).
      posts: desktopFB ? '[role="main"] [aria-posinset]'
        : '[data-tracking-duration-id], [role="article"], [data-pagelet^="FeedUnit"]',
      hide: (post) =>
        (desktopFB && hasRemoteAd(post)) ||
        hasLabel(post, /^(Ad|Sponsored|Reels|Reels and short videos)(\s*·.*)?$/) ||
        !!post.querySelector('a[href*="/reel/"], [aria-label^="View reel"]') ||
        // Home feed only, so pages and groups you visit on purpose still show.
        (/^\/(home\.php)?$/.test(location.pathname) &&
          hasLabel(post, /^(Follow|Join|People you may know|Suggested for you|Suggested groups)$/i)),
    },
  }[site];

  // Facebook swaps its bottom navigation for an "Open app" banner. Hide the banner and
  // add a bar that presses the site's own (top) tabs. Reels is deliberately left out.
  // ---------- Facebook: start on the Friends feed, with our own bottom bar ----------
  const DESKTOP_FRIENDS = '/?filter=friends&sk=h_chr';
  const DESKTOP_URL = {
    Friends: DESKTOP_FRIENDS, Events: '/events/?discover_tab=FRIENDS', Messages: '/messages/',
    Notifications: '/notifications/', Marketplace: '/marketplace/',
  };
  if (location.hostname === 'www.facebook.com' && desktopFB) {
    if (location.pathname === '/' && !location.search) location.replace(DESKTOP_FRIENDS);
    document.addEventListener('click', (e) => {
      const href = e.target.closest?.('a[href]')?.getAttribute('href');
      if (href !== '/' && href !== 'https://www.facebook.com/') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      location.assign(DESKTOP_FRIENDS);
    }, true);
  }

  // The phone site has no link to its Friends feed, so tap through Menu > Feeds > Friends.
  const step = () => { const [name, at] = (sessionStorage.csGo || '').split(':'); return Date.now() - at < 20000 ? name : ''; };
  const setStep = (name) => { if (name) sessionStorage.csGo = `${name}:${Date.now()}`; else delete sessionStorage.csGo; };
  const goFriends = () => { setStep('menu'); location.assign('/bookmarks/'); };
  const friendsChip = () => [...document.querySelectorAll('span')]
    .filter((el) => clean(el.textContent) === 'Friends' && el.getClientRects().length)
    .map((el) => el.closest('[role="button"]'))
    .find((chip) => chip?.parentElement.textContent.includes('Favorites'));
  // Which main screen is showing. The phone site often stays at "/", so go by title and header.
  const screen = () => {
    if (/^(Events|Notifications|Marketplace|Menu)$/.test(document.title)) return document.title;
    return [...document.querySelectorAll('.fixed-container.top span')]
      .some((el) => clean(el.textContent) === 'Messages') ? 'Messages' : '';
  };
  // Every load of the home page (launch or reload) heads for Friends, once.
  let autoStart = location.hostname === 'm.facebook.com' && location.pathname === '/' && !step();
  const openFriends = () => {
    if (autoStart && !screen() && document.querySelector('[role="tablist"] [aria-label^="Marketplace"]')) {
      autoStart = false;
      goFriends();
    } else if (step() === 'menu') {
      const feeds = document.querySelector('[aria-label="Feeds"]');
      if (feeds) { setStep('chip'); feeds.click(); }
    } else if (step() === 'chip') {
      const chip = friendsChip();
      if (chip) { setStep(''); chip.click(); }
    }
  };

  // [name, icon outline on a 24x24 grid]
  const tabs = [
    ['Friends', 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM2 21c0-4 3-7 7-7s7 3 7 7ZM16 3.5a4 4 0 0 1 0 7M18 14.5c2.500 1 4 3.500 4 6.500'],
    ['Events', 'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM3 10h18M8 3v4M16 3v4'],
    ['Messages', 'M12 3C7 3 3 6.700 3 11.500c0 2.500 1 4.500 3 6V21l3-1.700c1 .300 2 .400 3 .400 5 0 9-3.500 9-8.200S17 3 12 3ZM7.500 14l3-4 3 2 3-3'],
    ['Notifications', 'M6 9a6 6 0 0 1 12 0c0 5 2 7 2 8H4c0-1 2-3 2-8ZM10 20a2 2 0 0 0 4 0'],
    ['Marketplace', 'M4 4h16l1 5a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0ZM5 12v8h14v-8M10 20v-5h4v5'],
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
    }` + (desktopFB ? `
    /* A centred pill, clear of the chat windows in the corner. */
    #cs-bar { left: 50%; right: auto; bottom: 12px; width: 460px; transform: translateX(-50%);
      border: 1px solid #8884; border-radius: 14px; box-shadow: 0 2px 12px #0003; overflow: hidden; }
    #cs-bar button { cursor: pointer; }` : '');

  let bar;
  const facebookBar = () => {
    if (!desktopFB) {
      for (const banner of document.querySelectorAll('.fixed-container.bottom')) {
        banner.toggleAttribute('data-cs-hidden', hasLabel(banner, /^Open app$/));
      }
    }
    const siteTab = (name) => document.querySelector(`[role="tablist"] [aria-label^="${name}"]`);
    if (!bar) {
      bar = document.createElement('nav');
      bar.id = 'cs-bar';
      for (const [name, outline] of tabs) {
        const button = document.createElement('button');
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        const path = document.createElementNS(svg.namespaceURI, 'path');
        path.setAttribute('d', outline);
        svg.appendChild(path);
        button.append(svg, name, document.createElement('b'));
        button.addEventListener('click', () => {
          if (desktopFB) location.assign(DESKTOP_URL[name]);
          else if (name === 'Friends') goFriends();
          else if (name !== 'Events' && siteTab(name)) siteTab(name).click();
          else location.assign(`/${name.toLowerCase()}/`);
        });
        bar.appendChild(button);
      }
      style.textContent += barCSS;
    }
    const onFriends = desktopFB ? location.search.includes('filter=friends') : !!friendsChip();
    // Only write on change: every DOM write here triggers another scan.
    tabs.forEach(([name], i) => {
      const button = bar.children[i];
      const source = desktopFB
        ? document.querySelector(`[role="banner"] [aria-label^="${name === 'Messages' ? 'Messenger' : name}"]`)
        : siteTab(name);
      const count = source?.getAttribute('aria-label').match(/([\d,]+)\+? (new|unread)/)?.[1].replace(/,/g, '');
      const badge = !count || name === 'Friends' ? '' : count > 99 ? '99+' : count;
      if (button.lastChild.textContent !== badge) button.lastChild.textContent = badge;
      const here = name === 'Friends' ? onFriends
        : desktopFB ? location.pathname.startsWith(`/${name.toLowerCase()}`) : screen() === name;
      if (here) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
    // Only on main screens, so it never covers a message box or a listing.
    const show = desktopFB
      ? !!document.querySelector('[role="banner"]')
      : !!siteTab('Marketplace') || onFriends || !!screen();
    if (show && !bar.isConnected) document.documentElement.appendChild(bar);
    if (!show && bar.isConnected) bar.remove();
  };

  // The stories row at the top of the home feed: hide the whole feed row holding it.
  const hideStories = () => {
    const tile = document.querySelector('[data-type="vscroller"] [aria-label^="Create story"]');
    let row = tile;
    while (row && row.parentElement.dataset.type !== 'vscroller') row = row.parentElement;
    if (row) setHidden(row, true);
  };

  const filterMarketplace = () => {
    if (!location.pathname.startsWith('/marketplace')) return;
    if (desktopFB) {
      for (const link of document.querySelectorAll('a[href*="/marketplace/item/"]')) {
        let cell = link; // the grid cell is the last ancestor with no siblings below it
        while (cell.parentElement && cell.parentElement.children.length === 1) cell = cell.parentElement;
        cell.toggleAttribute('data-cs-hidden',
          MARKETPLACE_BLOCKED.test(`${link.getAttribute('aria-label')} ${link.textContent}`));
      }
      return;
    }
    // Phone: blank the card but keep its space, so the two-column grid and scrolling stay intact.
    for (const card of document.querySelectorAll('[data-tracking-duration-id]')) {
      const titles = [...card.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label'));
      card.toggleAttribute('data-cs-blank', MARKETPLACE_BLOCKED.test(`${titles.join(' ')} ${card.textContent}`));
    }
  };

  // Facebook sizes its off-screen spacers from data-actual-height, so keep that in step.
  const setHidden = (el, hide) => {
    el.toggleAttribute('data-cs-hidden', hide);
    if (site !== 'facebook' || !el.dataset.actualHeight) return;
    if (hide && el.dataset.actualHeight !== '1') {
      el.dataset.csHeight = el.dataset.actualHeight;
      el.dataset.actualHeight = '1';
    } else if (!hide && el.dataset.csHeight) {
      if (el.dataset.actualHeight === '1') el.dataset.actualHeight = el.dataset.csHeight;
      delete el.dataset.csHeight;
    }
  };

  // Feeds recycle DOM nodes, so every scan both hides and un-hides.
  const scan = () => {
    if (!style.isConnected) document.documentElement?.appendChild(style);
    if (desktopFB) {
      // The "Sponsored" box in the right-hand column.
      for (const box of document.querySelectorAll('[role="complementary"] span')) {
        if (box.textContent !== 'Sponsored') continue;
        let section = box;
        while (section.parentElement && !section.parentElement.matches('[role="complementary"]') &&
               section.parentElement.children.length === 1) section = section.parentElement;
        section.setAttribute('data-cs-hidden', '');
      }
    }
    if (rules) {
      for (const post of document.querySelectorAll(rules.posts)) {
        setHidden(post, rules.hide(post));
      }
    }
    if (site === 'instagram') { keepFollowing(); storiesRow(); createInBar(); }
    if (site === 'facebook') filterMarketplace();
    if (site === 'facebook') facebookBar();
    if (site === 'facebook' && !desktopFB) { openFriends(); hideStories(); }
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
                         attributes: true, attributeFilter: ['class', 'href', 'aria-label'] });
  scan();
})();
