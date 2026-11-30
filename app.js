/* 时光留声机 · 应用逻辑 */
(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const app = $('#app');
  const toastEl = $('#toast');
  const sheetEl = $('#sheet');
  const maskEl = $('#sheet-mask');

  const uid = () => Math.random().toString(36).slice(2, 10);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icon = (name, cls = '') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const chapterById = (id) => QUESTION_BANK.chapters.find((c) => c.id === id);

  let toastTimer = null;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('on'), 2200);
  }

  function fmtClock(sec) {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  /* ================= 数据 ================= */

  const KEY = 'sgl_state_v1';

  function demoState() {
    const mk = (chapter, title, summary, quote, meta, tags) => ({
      id: uid(), chapter, title, summary, quote, meta, tags: tags || [], audioId: null, photoId: null, accepted: true,
    });
    return {
      version: 1,
      demo: true,
      family: '林家',
      user: '小满',
      elder: {
        id: 'e1', name: '林德昌', relation: '爷爷', birthYear: 1943,
        hometown: '浙江 · 绍兴', job: '木匠', note: '做了四十七年木工',
      },
      stories: [
        mk('childhood', '井里的西瓜',
          '绍兴的老屋，灶台是黑的，水缸挨着灶台。夏天母亲把西瓜装在竹篮里，用绳吊进井里。傍晚提上来，切开，凉气顺着刀口冒出来。那口井后来填了，但他说，到现在吃西瓜，还是会先想起那口井。',
          '井水冰过的西瓜，中间那一口最甜。', '一九五〇年代 · 绍兴', ['童年', '母亲']),
        mk('childhood', '六个鸡蛋',
          '家里一年到头难得吃鸡蛋。他考上县里的中学那天，母亲煮了六个，用手帕包好，塞进他的布包。他一路没舍得吃，到学校打开，已经捂坏了。',
          '到了地方，鸡蛋坏了，我还是吃了两个。', '一九五六年 · 绍兴', ['童年', '母亲']),
        mk('youth', '一列开往北方的火车',
          '一九六八年，他二十五岁，第一次一个人出远门。绿皮车，站了十八个小时，怀里揣着母亲煮的鸡蛋，窗外从水田变成黄土。他说，那一夜没合眼，一直看着窗外。',
          '天快亮的时候，我看见地平线是黄的。', '一九六八年 · 北上', ['青春', '远行']),
        mk('youth', '一本翻烂的《木工手册》',
          '在工棚的油灯下，他借来一本《木工手册》，抄了整整两遍。书是别人的，还回去的时候，封面已经掉了。后来他自己买了一本，一直放到现在。',
          '书还回去的时候，我已经会做榫了。', '一九六九年 · 工棚', ['青春', '手艺']),
        mk('family', '供销社门口',
          '一九七〇年，别人介绍，在供销社门口见的第一面。她穿蓝布衫，手里拎着一斤毛线。他紧张，一句话没说，先递过去两个橘子。',
          '她后来跟我说，那两个橘子是酸的。', '一九七〇年 · 绍兴', ['成家', '奶奶']),
        mk('family', '一只樟木箱',
          '结婚时打的樟木箱，是他自己做的。箱角包了铜皮，锁扣是找镇上老师傅配的。搬了四次家，箱子一直跟着。现在放在老屋的阁楼上，里面是奶奶的几件旧衣裳。',
          '箱子还在，樟木味也还在。', '一九七一年 · 绍兴', ['成家', '物件']),
      ],
      photos: [],
      sessions: [
        { id: 's1', chapter: 'childhood', at: Date.now() - 86400000 * 9, minutes: 24, turns: 17 },
        { id: 's2', chapter: 'youth', at: Date.now() - 86400000 * 5, minutes: 21, turns: 15 },
        { id: 's3', chapter: 'family', at: Date.now() - 86400000 * 2, minutes: 26, turns: 19 },
      ],
      aiEnabled: false,
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return demoState();
      const s = JSON.parse(raw);
      if (!s || !s.version) return demoState();
      return s;
    } catch (e) {
      return demoState();
    }
  }

  let state = loadState();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { toast('本地存储已满'); } };

  const storiesOf = (cid) => state.stories.filter((s) => s.chapter === cid && s.accepted !== false);
  const chapterDone = (cid) => storiesOf(cid).length >= 2;
  const chaptersDone = () => QUESTION_BANK.chapters.filter((c) => chapterDone(c.id)).length;
  const currentChapter = () => QUESTION_BANK.chapters.find((c) => !chapterDone(c.id)) || null;
  const bookTitle = () => `${state.elder.name}的人生之书`;
  const progress = () => {
    const total = QUESTION_BANK.chapters.length;
    const done = chaptersDone();
    const partial = QUESTION_BANK.chapters.reduce((n, c) => n + Math.min(storiesOf(c.id).length, 2) / 2, 0);
    return clamp(Math.round((partial / total) * 100), 0, 100);
  };
  const totalMinutes = () => state.sessions.reduce((n, s) => n + (s.minutes || 0), 0);

  /* ================= IndexedDB（音频 / 照片） ================= */

  const idb = {
    db: null,
    open() {
      if (this.db) return Promise.resolve(this.db);
      return new Promise((resolve, reject) => {
        const req = indexedDB.open('sgl_media', 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('audio')) db.createObjectStore('audio');
          if (!db.objectStoreNames.contains('photo')) db.createObjectStore('photo');
        };
        req.onsuccess = () => { this.db = req.result; resolve(this.db); };
        req.onerror = () => reject(req.error);
      });
    },
    async put(store, key, val) {
      try {
        const db = await this.open();
        return await new Promise((res, rej) => {
          const tx = db.transaction(store, 'readwrite');
          tx.objectStore(store).put(val, key);
          tx.oncomplete = () => res(true);
          tx.onerror = () => rej(tx.error);
        });
      } catch (e) { return false; }
    },
    async get(store, key) {
      try {
        const db = await this.open();
        return await new Promise((res, rej) => {
          const tx = db.transaction(store, 'readonly');
          const r = tx.objectStore(store).get(key);
          r.onsuccess = () => res(r.result);
          r.onerror = () => rej(r.error);
        });
      } catch (e) { return null; }
    },
  };

  const audioCache = new Map();
  let currentAudio = null;

  async function playAudio(id) {
    if (!id) return;
    try {
      if (currentAudio) { currentAudio.pause(); currentAudio = null; }
      let blob = audioCache.get(id);
      if (!blob) {
        blob = await idb.get('audio', id);
        if (blob) audioCache.set(id, blob);
      }
      if (!blob) return toast('这段原声还没有录下来');
      currentAudio = new Audio(URL.createObjectURL(blob));
      await currentAudio.play();
      toast('正在回放原声');
    } catch (e) { toast('暂时无法播放'); }
  }

  /* ================= 状态与路由 ================= */

  let view = { name: 'home' };
  let live = null;
  let timerId = null;

  function go(name, params = {}) {
    view = { name, ...params };
    if (name !== 'interview' && timerId) { clearInterval(timerId); timerId = null; }
    render();
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  }

  function render() {
    const map = {
      home: viewHome, intake: viewIntake, plan: viewPlan, interview: viewInterview,
      cards: viewCards, photos: viewPhotos, photoDetail: viewPhotoDetail,
      book: viewBook, reader: viewReader, me: viewMe,
    };
    app.innerHTML = (map[view.name] || viewHome)();
    if (view.name === 'interview') mountInterview();
    if (view.name === 'photos') mountPhotos();
    if (view.name === 'photoDetail') mountPhotoDetail();
    if (view.name === 'reader') mountReader();
    if (view.name === 'me') checkAI();
  }

  /* ================= 通用组件 ================= */

  const tabbar = (active) => `
    <nav class="tabbar">
      <button data-act="nav" data-to="home" class="${active === 'home' ? 'on' : ''}">${icon('home')}<span>首页</span></button>
      <button data-act="nav" data-to="plan" class="${active === 'plan' ? 'on' : ''}">${icon('mic')}<span>访谈</span></button>
      <button data-act="nav" data-to="book" class="${active === 'book' ? 'on' : ''}">${icon('book')}<span>人生之书</span></button>
      <button data-act="nav" data-to="me" class="${active === 'me' ? 'on' : ''}">${icon('user')}<span>我的</span></button>
    </nav>`;

  const topbar = (title, sub, back) => `
    <div class="topbar">
      ${back ? `<button class="icon-btn" data-act="back" aria-label="返回">${icon('left')}</button>` : ''}
      <div class="grow">
        <div class="title">${esc(title)}</div>
        ${sub ? `<div class="sub">${esc(sub)}</div>` : ''}
      </div>
      <div class="avatar">${esc((state.user || '我').slice(-1))}</div>
    </div>`;

  const emptyBlock = (t, s, action) => `
    <div class="empty">
      <div class="ic">${icon('quote')}</div>
      <div class="t">${esc(t)}</div>
      <div class="small">${esc(s)}</div>
      ${action || ''}
    </div>`;

  /* ================= 首页 ================= */

  function viewHome() {
    if (!state.elder) return viewIntake();
    const e = state.elder;
    const done = chaptersDone();
    const next = currentChapter();
    const pct = progress();
    const lastStory = state.stories[state.stories.length - 1];
    const age = new Date().getFullYear() - (Number(e.birthYear) || 1943);

    return `
    <div class="screen">
      ${topbar('时光留声机', `家庭空间 · ${state.family}`, false)}
      <div class="home-head">
        <div>
          <div class="hello">${new Date().getHours() < 12 ? '上午好' : new Date().getHours() < 18 ? '下午好' : '晚上好'}</div>
          <div class="name">${state.user && state.user !== '我' ? esc(state.user) + '，' : ''}今天想问点什么？</div>
        </div>
      </div>

      <section class="elder-card" data-act="nav" data-to="plan">
        <div class="seal">${esc(e.name.slice(0, 1))}</div>
        <div class="meta">${state.demo ? '<span class="tag">示例</span>' : ''} ${esc(e.relation)} · ${age} 岁</div>
        <div class="name">${esc(e.name)}</div>
        <div class="desc">${esc(e.hometown)} · ${esc(e.job)}</div>
        <div class="progress-line"><div class="bar"><i style="width:${pct}%"></i></div><span class="pct">${pct}%</span></div>
        <div class="last">${lastStory ? `上次聊到：${esc(lastStory.title)}` : '还没有开始第一次访谈'}</div>
        <div class="cta">
          <b>${next ? `继续第 ${next.no} 章 · ${next.title}` : '全部篇章已完成'}</b>
          <div class="go">${icon('right')}</div>
        </div>
      </section>

      <div class="stats">
        <div class="stat"><b>${state.stories.length}</b><span>个故事</span></div>
        <div class="stat"><b>${done}/6</b><span>章完成</span></div>
        <div class="stat"><b>${totalMinutes()}</b><span>分钟原声</span></div>
      </div>

      <div class="section-head"><div class="t">接下来</div><div class="more">一次只聊一件事</div></div>

      ${next ? `
      <div class="action-row" data-act="start" data-chapter="${next.id}">
        <div class="ico">${icon('mic')}</div>
        <div class="grow">
          <div class="t">第 ${next.no} 章 · ${next.title}</div>
          <div class="s">${next.subtitle} · 约 25 分钟</div>
        </div>
        ${icon('right')}
      </div>` : ''}

      <div class="action-row" data-act="nav" data-to="photos">
        <div class="ico">${icon('camera')}</div>
        <div class="grow">
          <div class="t">整理老照片</div>
          <div class="s">修复上色，配到故事里 · ${state.photos.length} 张</div>
        </div>
        ${icon('right')}
      </div>

      <div class="action-row" data-act="nav" data-to="book">
        <div class="ico">${icon('book')}</div>
        <div class="grow">
          <div class="t">预览《${esc(bookTitle())}》</div>
          <div class="s">已成稿 ${pct}%${state.stories.length ? ` · ${state.stories.length} 个故事` : ''}</div>
        </div>
        ${icon('right')}
      </div>

      <div class="quote-card">
        ${esc(next ? next.line : '一个人真正的遗产，是他被记住的样子。')}
        <small>${next ? `第 ${next.no} 章 · ${next.title}` : '写在最后'}</small>
      </div>

      <div style="height:20px"></div>
      ${tabbar('home')}
    </div>`;
  }

  /* ================= 新建长辈 ================= */

  function viewIntake() {
    return `
    <div class="screen bare">
      <div class="topbar"><div class="grow"><div class="sub">第一步</div><div class="title">先认识一下他</div></div></div>
      <div class="pad" style="padding-top:8px">
        <h1 class="h1">我们要采访的<br>是一位怎样的人？</h1>
        <p class="lead mt-8">这些信息只用来生成更合适的问题，不会对外分享。</p>

        <form id="intake-form">
          <div class="field"><label>称呼</label><input class="input" name="name" placeholder="比如：爷爷、外婆、父亲" value="" required></div>
          <div class="field"><label>名字</label><input class="input" name="realname" placeholder="比如：林德昌" value=""></div>
          <div class="field" style="display:flex;gap:10px">
            <div style="flex:1"><label>出生年份</label><input class="input" name="birthYear" inputmode="numeric" placeholder="1943" value=""></div>
            <div style="flex:1"><label>家乡</label><input class="input" name="hometown" placeholder="浙江 · 绍兴" value=""></div>
          </div>
          <div class="field"><label>他靠什么养活一家人</label><input class="input" name="job" placeholder="木匠、教师、纺织工……" value=""></div>
          <button class="btn block amber mt-24" type="submit">生成第一份访谈提纲</button>
        </form>
        <p class="hint mt-12">建议先建一位。之后可以在「我的」里添加更多长辈。</p>
      </div>
    </div>`;
  }

  /* ================= 访谈计划 ================= */

  function viewPlan() {
    if (!state.elder) return viewIntake();
    const e = state.elder;
    const next = currentChapter();
    return `
    <div class="screen">
      ${topbar('访谈计划', `${e.name} · ${e.hometown}`, true)}
      <div class="plan-hero">
        <div class="eyebrow">六个人生篇章</div>
        <h1 class="h1 mt-8">${next ? `第 ${next.no} 章<br>${next.title}` : '六个篇章，都聊过了'}</h1>
        <p class="lead mt-8">${next ? esc(next.intro) : '可以补访、整理照片，或者直接开始成书。'}</p>
        ${next ? `<div class="mt-12" style="display:flex;gap:8px"><span class="chip">${icon('clock')} 约 25 分钟</span><span class="chip">8 个主问题</span><span class="chip">可随时暂停</span></div>` : ''}
      </div>

      <div class="section-head"><div class="t">全部篇章</div><div class="more">${chaptersDone()}/6 完成</div></div>
      ${QUESTION_BANK.chapters.map((c) => {
        const n = storiesOf(c.id).length;
        const done = n >= 2;
        const now = next && next.id === c.id;
        return `<div class="chapter-row ${done ? 'done' : ''} ${now ? 'now' : ''}" ${done || now ? `data-act="start" data-chapter="${c.id}"` : 'data-act="locked"'}>
          <div class="no">${c.no}</div>
          <div class="grow"><div class="t">${c.title}</div><div class="s">${c.subtitle}</div></div>
          <div class="st">${done ? '已完成' : now ? '进行中' : n ? `${n} 个故事` : '待开始'}</div>
        </div>`;
      }).join('')}

      ${next ? `<div style="padding:0 20px" class="mt-24"><button class="btn block" data-act="start" data-chapter="${next.id}">开始第 ${next.no} 章 · ${next.title}</button></div>` : ''}

      <div class="quote-card">访谈前，把手机放在桌上，倒两杯茶。<br>不用照着问题念，像聊天一样就好。<small>访谈小贴士</small></div>
      <div style="height:20px"></div>
      ${tabbar('plan')}
    </div>`;
  }

  /* ================= 访谈进行中 ================= */

  function createLive(chapterId) {
    const ch = chapterById(chapterId);
    const qs = QUESTION_BANK.questions[chapterId].slice();
    return {
      chapter: ch, qs, idx: 0, probeCount: 0, usedProbes: new Set(),
      turns: [], startedAt: Date.now(), current: null,
      recording: false, asr: null, recorder: null, stream: null, chunks: [],
      finalText: '', interim: '', lastAudio: null, submitting: false, note: '',
      phase: 'ask', followups: [], followupsDone: false,
    };
  }

  function viewInterview() {
    if (!live) { location.hash = ''; return viewHome(); }
    const q = live.current || { text: live.qs[0].q, kind: 'main' };
    return `
    <div class="iv">
      <div class="iv-top">
        <button class="icon-btn" data-act="end-session" aria-label="结束">${icon('x')}</button>
        <div class="meta"><b>第 ${live.chapter.no} 章 · ${live.chapter.title}</b><span><span class="rec-dot"></span><span id="timer">00:00</span> · 正在记录</span></div>
        <button class="icon-btn" data-act="finish-now" aria-label="结束并整理">${icon('check')}</button>
      </div>
      <div class="iv-progress">${live.qs.map((_, i) => `<i class="${i <= live.idx ? 'on' : ''}"></i>`).join('')}</div>

      <div class="iv-body">
        <div class="iv-qbox">
          <div class="idx">第 ${live.idx + 1} / ${live.qs.length} 问 ${live.probeCount ? `· 追问 ${live.probeCount}` : ''}</div>
          <div class="q" id="q-text">${esc(q.text)}</div>
          <div class="note">${icon('spark')}<span id="q-note">${live.note ? esc(live.note) : '问具体的场景，不问抽象的评价'}</span></div>
        </div>

        <div class="probes" id="probes">${renderProbes()}</div>

        <div class="iv-log" id="iv-log">${renderTurns()}</div>
        <div class="iv-live" id="iv-live"></div>
      </div>

      <div class="iv-controls">
        <div class="wave" id="wave">${Array.from({ length: 18 }, (_, i) => `<i style="animation-delay:${(i % 9) * 0.09}s"></i>`).join('')}</div>
        <div class="mic-row">
          <button class="mic" id="mic" data-act="mic" aria-label="开始说话">${icon('mic')}</button>
          <div class="mic-hint" id="mic-hint"><b>轻点，让${esc(state.elder.relation)}慢慢说</b>转写会自动记录，也可以直接打字</div>
        </div>
        <div class="iv-tools">
          <button class="btn ghost sm" data-act="skip">跳过这题</button>
          <button class="btn ghost sm" data-act="type">改用打字</button>
          <button class="btn sm" data-act="pause">今天先到这儿</button>
        </div>
        <div class="iv-text hidden" id="iv-text">
          <textarea class="textarea" id="answer-text" placeholder="把${esc(state.elder.relation)}刚刚说的话，记在这里……"></textarea>
          <button class="btn block amber mt-8" data-act="submit-text">记下了，下一句</button>
        </div>
      </div>
    </div>`;
  }

  function renderProbes() {
    // 追问建议改为“回答之后”出现，见 renderTurns()
    return '';
  }

  function renderTurns() {
    const turns = live.turns.slice();
    while (turns.length && turns[turns.length - 1].role === 'q') turns.pop();
    if (!turns.length) {
      return `<div class="iv-empty">
        <div class="listen-orb"><span>${esc(state.elder.name.slice(0, 1))}</span></div>
        <div class="iv-empty-text">正在聆听<br><em>不用急着回答，等他想一想。</em></div>
      </div>`;
    }
    let html = turns.slice(-6).map((t) => `
      <div class="turn ${t.role}">
        <div class="who">${t.role === 'q' ? '问' : esc(state.elder.relation) + '说'}</div>
        <div class="txt">${esc(t.text)}</div>
      </div>`).join('');

    if (live.phase === 'thinking') {
      html += `<div class="ai-think"><span class="spinner"></span><span>AI 正在想下一句……</span></div>`;
    }

    if (live.phase === 'choose' && (live.followups || []).length) {
      html += `<div class="followups">
        <div class="fu-title">AI 想追问</div>
        ${live.followups.map((q, i) => `<button class="fu" data-act="probe" data-text="${esc(q)}"><b>${i + 1}</b><span>${esc(q)}</span></button>`).join('')}
      </div>`;
    }

    return html;
  }

  function paintQuestion() {
    const q = live.current;
    const qt = $('#q-text');
    if (qt) qt.textContent = q.text;
    const idx = $('.iv-qbox .idx');
    if (idx) idx.innerHTML = `第 ${live.idx + 1} / ${live.qs.length} 问 ${live.probeCount ? `· 追问 ${live.probeCount}` : ''}`;
    const note = $('#q-note');
    if (note) note.textContent = live.note || '问具体的场景，不问抽象的评价';
    const probes = $('#probes');
    if (probes) probes.innerHTML = renderProbes();
    $$('.iv-progress i').forEach((el, i) => el.classList.toggle('on', i <= live.idx));
  }

  function paintTurns() {
    const log = $('#iv-log');
    if (log) { log.innerHTML = renderTurns(); log.scrollTop = log.scrollHeight; }
  }

  function ask(text, kind, note) {
    live.current = { text, kind };
    live.note = note || '';
    live.turns.push({ role: 'q', text });
    live.finalText = '';
    live.interim = '';
    live.phase = 'ask';
    live.followups = [];
    live.followupsDone = false;
    const lv = $('#iv-live');
    if (lv) lv.innerHTML = '';
    paintQuestion();
    paintTurns();
  }

  const DEMO_ANSWER = '我十七岁跟师傅学木工，第一天他让我磨了一上午的刨子，手都磨破了。';

  function mountInterview() {
    if (!live) return;
    if (!live.current) ask(live.qs[0].q, 'main');
    startTimer();
    const ta = $('#answer-text');
    if (ta) {
      ta.value = '';
      ta.addEventListener('keydown', (e) => {
        // 演示模式：在“改用打字”的输入框里按 Enter，自动填入示例回答并提交
        if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
          e.preventDefault();
          if (!ta.value.trim()) ta.value = DEMO_ANSWER;
          setTimeout(() => { if (live && !live.submitting) submitFromText(); }, 320);
          return;
        }
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); submitFromText(); }
      });
    }
  }

  function startTimer() {
    if (timerId) clearInterval(timerId);
    timerId = setInterval(() => {
      const el = $('#timer');
      if (!el) return;
      el.textContent = fmtClock(Math.floor((Date.now() - live.startedAt) / 1000));
    }, 1000);
  }

  /* ---------- 录音与转写 ---------- */

  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

  function startASR() {
    if (!SR) return;
    try {
      const r = new SR();
      r.lang = 'zh-CN';
      r.continuous = true;
      r.interimResults = true;
      r.onresult = (ev) => {
        let interim = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const txt = ev.results[i][0].transcript;
          if (ev.results[i].isFinal) live.finalText += txt;
          else interim += txt;
        }
        live.interim = interim;
        const lv = $('#iv-live');
        if (lv) lv.innerHTML = `${esc(live.finalText)}<span class="interim">${esc(interim)}</span>`;
        const hint = $('#mic-hint');
        if (hint) hint.innerHTML = '<b>正在听……</b>说完轻点一下，我们继续';
      };
      r.onerror = (e) => {
        if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
          toast('浏览器没有开放语音识别，可以改用打字');
          live.asr = null;
        }
      };
      r.onend = () => {
        if (live.recording && live.asr === r) { try { r.start(); } catch (e) {} }
      };
      r.start();
      live.asr = r;
    } catch (e) { live.asr = null; }
  }

  function stopASR() {
    if (live.asr) { try { live.asr.onend = null; live.asr.stop(); } catch (e) {} live.asr = null; }
  }

  async function beginCapture() {
    live.finalText = '';
    live.interim = '';
    live.lastAudio = null;
    let micOk = false;
    try {
      live.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      live.recorder = new MediaRecorder(live.stream);
      live.chunks = [];
      live.recorder.ondataavailable = (e) => { if (e.data && e.data.size) live.chunks.push(e.data); };
      live.recorder.start(400);
      micOk = true;
    } catch (e) {
      micOk = false;
    }
    startASR();
    live.recording = true;
    const mic = $('#mic');
    if (mic) { mic.classList.add('rec'); mic.innerHTML = icon('pause'); }
    const wave = $('#wave');
    if (wave) wave.classList.add('on');
    const hint = $('#mic-hint');
    if (hint) hint.innerHTML = micOk ? '<b>正在听……</b>说完轻点一下，我们继续' : '<b>麦克风不可用</b>可以点「改用打字」';
    const liveEl = $('#iv-live');
    if (liveEl && live.asr) liveEl.innerHTML = '<span class="interim">正在转写……</span>';
  }

  async function stopCapture() {
    live.recording = false;
    stopASR();
    const mic = $('#mic');
    if (mic) { mic.classList.remove('rec'); mic.innerHTML = icon('mic'); }
    const wave = $('#wave');
    if (wave) wave.classList.remove('on');

    if (live.recorder && live.recorder.state !== 'inactive') {
      const blob = await new Promise((resolve) => {
        live.recorder.onstop = () => resolve(new Blob(live.chunks, { type: live.recorder.mimeType || 'audio/webm' }));
        try { live.recorder.stop(); } catch (e) { resolve(null); }
      });
      if (blob && blob.size > 800) {
        const id = uid();
        audioCache.set(id, blob);
        idb.put('audio', id, blob);
        live.lastAudio = id;
      }
    }
    if (live.stream) live.stream.getTracks().forEach((t) => t.stop());
    live.stream = null;
    live.recorder = null;
  }

  async function submitAnswer(text) {
    if (live.submitting) return;
    text = String(text || '').trim();
    if (!text) { toast('还没有听到回答，再试一次'); return; }
    if (text.length < 2) { toast('再多说一点点'); return; }

    live.submitting = true;
    if (live.recording) await stopCapture();

    live.turns.push({ role: 'a', text, audioId: live.lastAudio || null });
    live.lastAudio = null;
    paintTurns();
    const lv = $('#iv-live'); if (lv) lv.innerHTML = '';
    const ta = $('#answer-text'); if (ta) ta.value = '';
    $('#iv-text')?.classList.add('hidden');
    const hint = $('#mic-hint');
    if (hint) hint.innerHTML = '<b>记下了</b>AI 正在想下一句……';

    live.submitting = false;

    // 第一次回答完，AI 先“想一想”，再把三条追问建议摆出来
    if (live.probeCount === 0 && !live.followupsDone) {
      live.followupsDone = true;
      live.phase = 'thinking';
      paintTurns();
      const hint = $('#mic-hint');
      if (hint) hint.innerHTML = '<b>AI 正在想下一句……</b>它会在刚才的回答里找细节';
      setTimeout(() => {
        if (!live || live.phase !== 'thinking') return;
        live.phase = 'choose';
        live.followups = (live.qs[live.idx].probes || []).slice(0, 3);
        paintTurns();
        const h = $('#mic-hint');
        if (h) h.innerHTML = '<b>AI 想追问</b>点一个继续，或直接说下一段';
      }, 1600);
      return;
    }

    let nxt = null;
    if (state.aiEnabled) nxt = await nextAI(text);
    if (!nxt) nxt = nextLocal(text);

    if (nxt.kind === 'end') { finishSession(true); return; }

    if (nxt.kind === 'main') {
      const hint2 = $('#mic-hint');
      if (hint2) hint2.innerHTML = `<b>轻点，让${esc(state.elder.relation)}慢慢说</b>转写会自动记录，也可以直接打字`;
      ask(nxt.text, 'main', nxt.note);
    } else {
      ask(nxt.text, 'probe', nxt.note || '顺着刚才的话，再往下问一层');
    }
  }

  function pickProbe(answer, q) {
    for (const h of QUESTION_BANK.hooks) {
      if (h.keys.some((k) => answer.includes(k)) && !live.usedProbes.has(h.q)) {
        live.usedProbes.add(h.q);
        return h.q;
      }
    }
    const list = (q.probes || []).filter((p) => !live.usedProbes.has(p));
    if (list.length) { live.usedProbes.add(list[0]); return list[0]; }
    return null;
  }

  function nextLocal(answer) {
    const q = live.qs[live.idx];
    if (live.probeCount < 2) {
      const p = pickProbe(answer, q);
      if (p) { live.probeCount += 1; return { kind: 'probe', text: p }; }
    }
    live.idx += 1;
    live.probeCount = 0;
    if (live.idx >= live.qs.length) return { kind: 'end' };
    return { kind: 'main', text: live.qs[live.idx].q };
  }

  async function nextAI(answer) {
    try {
      const r = await fetch('api/interview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          elder: state.elder,
          chapter: live.chapter,
          turns: live.turns.slice(-8),
          asked: live.turns.filter((t) => t.role === 'q').map((t) => t.text),
          probesUsed: live.probeCount,
        }),
      });
      const d = await r.json();
      if (!d.enabled || !d.question) return null;
      if (d.kind === 'probe' && live.probeCount < 2) {
        live.probeCount += 1;
        return { kind: 'probe', text: d.question, note: d.note };
      }
      live.idx += 1;
      live.probeCount = 0;
      if (live.idx >= live.qs.length) return { kind: 'end' };
      return { kind: 'main', text: d.question, note: d.note };
    } catch (e) { return null; }
  }

  /* ---------- 收束 ---------- */

  function titleFrom(text) {
    const first = String(text).split(/[。！？!?；;]/)[0].replace(/^[，,、\s]+/, '');
    const clause = first.split(/[，,、；;：:]/)[0];
    const base = clause.length >= 6 ? clause : first;
    const t = base.length > 16 ? base.slice(0, 16) : base;
    return t.replace(/[，,、；;：:\s]+$/, '') || '一段没有讲完的往事';
  }

  function quoteFrom(text) {
    const parts = String(text).split(/[。！？!?]/).map((s) => s.trim()).filter(Boolean);
    const pick = parts.sort((a, b) => b.length - a.length)[0] || text;
    return pick.slice(0, 46) + (pick.length > 46 ? '…' : '');
  }

  function finishSession(auto) {
    if (timerId) { clearInterval(timerId); timerId = null; }
    const answers = live.turns.filter((t) => t.role === 'a' && t.text.length >= 10);
    const chosen = answers.sort((a, b) => b.text.length - a.text.length).slice(0, 3);
    state.review = chosen.map((a) => ({
      id: uid(),
      chapter: live.chapter.id,
      title: titleFrom(a.text),
      summary: a.text,
      quote: quoteFrom(a.text),
      meta: `${new Date().getFullYear()} · 访谈整理`,
      audioId: a.audioId || null,
      accepted: true,
    }));
    state.sessions.push({
      id: uid(), chapter: live.chapter.id, at: Date.now(),
      minutes: Math.max(1, Math.round((Date.now() - live.startedAt) / 60000)),
      turns: live.turns.length,
    });
    save();
    const ch = live.chapter;
    live = null;
    go('cards', { chapterId: ch.id });
    if (auto && chosen.length === 0) toast('这次聊得短，下次可以再多问一会儿');
  }

  /* ================= 故事卡 ================= */

  function viewCards() {
    const cards = state.review || [];
    const ch = chapterById(view.chapterId);
    return `
    <div class="screen bare">
      <div class="topbar">
        <button class="icon-btn" data-act="back">${icon('left')}</button>
        <div class="grow"><div class="title">这次聊到的</div><div class="sub">${ch ? `第 ${ch.no} 章 · ${ch.title}` : '访谈整理'}</div></div>
      </div>
      <div class="pad" style="padding-top:4px">
        <h1 class="h1">${cards.length ? `收下 ${cards.length} 个故事` : '这次没有留下故事'}</h1>
        <p class="lead mt-8">${cards.length ? 'AI 把刚才的话整理成了故事卡。标题和文字都可以改，改完再收进书里。' : '没关系，第一次总是难的。下次从一个具体的小物件聊起。'}</p>
      </div>

      ${cards.map((c, i) => `
        <div class="story-card" data-card="${c.id}">
          <div class="meta"><span class="tag">${esc(ch ? ch.title : '')}</span><span>${esc(c.meta)}</span>${c.audioId ? `<span style="margin-left:auto;display:flex;align-items:center;gap:4px">${icon('wave')} 有原声</span>` : ''}</div>
          <input class="title" data-edit="title" value="${esc(c.title)}" aria-label="故事标题">
          <textarea class="summary" data-edit="summary" aria-label="故事内容">${esc(c.summary)}</textarea>
          <div class="quote">“${esc(c.quote)}”</div>
          <div class="foot">
            <div class="keep">收进书里 <span class="switch on" data-act="toggle-keep"></span></div>
            ${c.audioId ? `<button class="chip" data-act="play" data-audio="${c.audioId}">${icon('play')} 听原声</button>` : '<span class="tiny muted">未录音</span>'}
          </div>
        </div>`).join('')}

      <div class="pad mt-24">
        <button class="btn block amber" data-act="accept-cards" ${cards.length ? '' : 'disabled'}>收进《${esc(bookTitle())}》</button>
        <button class="btn block ghost mt-8" data-act="nav" data-to="plan">再聊一章</button>
      </div>
      <div style="height:24px"></div>
    </div>`;
  }

  /* ================= 照片 ================= */

  function viewPhotos() {
    return `
    <div class="screen">
      ${topbar('老照片', '修复 · 上色 · 配故事', true)}
      <div class="pad">
        <h1 class="h1">照片会旧，<br>记忆不会。</h1>
        <p class="lead mt-8">上传老照片，自动增强清晰度、上色，再配到对应的故事里。</p>
      </div>
      <div class="photo-grid" id="photo-grid">
        ${state.photos.map((p) => `<button class="photo-cell" data-act="open-photo" data-id="${p.id}"><img data-photo="${p.id}" alt=""><span class="badge">${p.storyId ? '已配故事' : '待配'}</span></button>`).join('')}
        <label class="photo-cell upload-cell">
          ${icon('plus')}<span>上传</span>
          <input type="file" accept="image/*" id="photo-input" multiple hidden>
        </label>
      </div>
      <div class="pad mt-20">
        <div class="card pad">
          <div class="h3">怎么配故事？</div>
          <p class="small muted mt-8">点开一张照片，选择它对应的故事。成书时，照片会排在那一页。</p>
        </div>
        <p class="hint mt-12">演示版使用本地图像增强（对比度、锐化、暖色调）。接入修复模型后，可实现划痕修复与真实上色。</p>

        <div class="steps mt-20">
          <div class="step"><b>01</b><span>上传一张老照片，或翻拍相册里的一张</span></div>
          <div class="step"><b>02</b><span>左右拖动滑杆，看修复前后的差别</span></div>
          <div class="step"><b>03</b><span>选一个故事，成书时它会排在那一段旁边</span></div>
        </div>
      </div>
      <div style="height:20px"></div>
      ${tabbar('photos')}
    </div>`;
  }

  async function mountPhotos() {
    for (const p of state.photos) {
      const img = $(`img[data-photo="${p.id}"]`);
      if (!img) continue;
      const rec = await idb.get('photo', p.id);
      if (rec && rec.enh) img.src = rec.enh;
    }
    const input = $('#photo-input');
    if (input) input.addEventListener('change', handlePhotoFiles);
  }

  async function handlePhotoFiles(e) {
    const files = [...e.target.files].slice(0, 6);
    if (!files.length) return;
    toast('正在处理照片…');
    for (const f of files) {
      try {
        const { orig, enh } = await processPhoto(f);
        const id = uid();
        await idb.put('photo', id, { orig, enh });
        state.photos.push({ id, storyId: null, at: Date.now() });
        save();
      } catch (err) { console.error(err); }
    }
    toast('照片处理好了');
    render();
  }

  function processPhoto(file) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        const max = 1100;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const w = Math.round(img.width * scale), h = Math.round(img.height * scale);
        const base = document.createElement('canvas');
        base.width = w; base.height = h;
        const ctx = base.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        const orig = base.toDataURL('image/jpeg', 0.86);
        const enh = enhance(base);
        URL.revokeObjectURL(url);
        resolve({ orig, enh });
      };
      img.onerror = reject;
      img.src = url;
    });
  }

  function enhance(canvas) {
    const w = canvas.width, h = canvas.height;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    ctx.drawImage(canvas, 0, 0);
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    const contrast = 1.12;
    for (let i = 0; i < d.length; i += 4) {
      let r = d[i], g = d[i + 1], b = d[i + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      // 轻度去灰 + 暖色
      r = lum + (r - lum) * 1.06;
      g = lum + (g - lum) * 1.02;
      b = lum + (b - lum) * 0.92;
      r = (r - 128) * contrast + 128 + 6;
      g = (g - 128) * contrast + 128 + 2;
      b = (b - 128) * contrast + 128 - 8;
      d[i] = clamp(r, 0, 255);
      d[i + 1] = clamp(g, 0, 255);
      d[i + 2] = clamp(b, 0, 255);
    }
    ctx.putImageData(img, 0, 0);
    // 简单锐化
    try {
      const src = ctx.getImageData(0, 0, w, h);
      const out = ctx.createImageData(w, h);
      const s = src.data, o = out.data;
      const k = [0, -0.28, 0, -0.28, 2.12, -0.28, 0, -0.28, 0];
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          for (let ch = 0; ch < 3; ch++) {
            let v = 0, ki = 0;
            for (let dy = -1; dy <= 1; dy++) {
              for (let dx = -1; dx <= 1; dx++) {
                v += s[((y + dy) * w + (x + dx)) * 4 + ch] * k[ki++];
              }
            }
            o[(y * w + x) * 4 + ch] = clamp(v, 0, 255);
          }
          o[(y * w + x) * 4 + 3] = 255;
        }
      }
      // 边缘保留原图
      for (let x = 0; x < w; x++) for (let ch = 0; ch < 3; ch++) {
        o[x * 4 + ch] = s[x * 4 + ch];
        o[((h - 1) * w + x) * 4 + ch] = s[((h - 1) * w + x) * 4 + ch];
      }
      ctx.putImageData(out, 0, 0);
    } catch (e) { /* 忽略 */ }
    return c.toDataURL('image/jpeg', 0.9);
  }

  function viewPhotoDetail() {
    const p = state.photos.find((x) => x.id === view.id);
    if (!p) return viewPhotos();
    return `
    <div class="screen bare">
      ${topbar('照片', '拖动中间，看修复前后', true)}
      <div class="compare" id="compare">
        <img id="cmp-before" alt="修复前">
        <img class="after" id="cmp-after" alt="修复后" style="clip-path:inset(0 0 0 50%)">
        <span class="lab" style="left:10px">原图</span>
        <span class="lab" style="right:10px">增强</span>
        <div class="handle" id="cmp-handle"></div>
        <input type="range" min="0" max="100" value="50" id="cmp-range" aria-label="对比">
      </div>
      <div class="pad mt-20">
        <div class="field">
          <label>这张照片，讲的是哪段故事？</label>
          <select class="select" id="photo-story">
            <option value="">暂不配故事</option>
            ${state.stories.map((s) => `<option value="${s.id}" ${p.storyId === s.id ? 'selected' : ''}>${esc(s.title)} · ${esc(chapterById(s.chapter)?.title || '')}</option>`).join('')}
          </select>
        </div>
        <div style="display:flex;gap:10px;margin-top:16px">
          <button class="btn ghost" data-act="del-photo" data-id="${p.id}">${icon('trash')} 删除</button>
          <button class="btn grow" data-act="back">保存</button>
        </div>
        <p class="hint mt-12">保存后，这张照片会出现在对应故事的页面里。</p>
      </div>
    </div>`;
  }

  async function mountPhotoDetail() {
    const p = state.photos.find((x) => x.id === view.id);
    if (!p) return;
    const rec = await idb.get('photo', p.id);
    if (!rec) return;
    $('#cmp-before').src = rec.orig;
    $('#cmp-after').src = rec.enh;
    const range = $('#cmp-range');
    const after = $('#cmp-after');
    const handle = $('#cmp-handle');
    const setPos = (v) => {
      after.style.clipPath = `inset(0 0 0 ${v}%)`;
      handle.style.left = v + '%';
    };
    range.addEventListener('input', () => setPos(range.value));
    const sel = $('#photo-story');
    sel.addEventListener('change', () => {
      state.stories.forEach((s) => { if (s.photoId === p.id) s.photoId = null; });
      p.storyId = sel.value || null;
      if (p.storyId) {
        const st = state.stories.find((x) => x.id === p.storyId);
        if (st) st.photoId = p.id;
      }
      save();
      toast(sel.value ? '已配到故事' : '已取消配对');
    });
  }

  async function mountReader() {
    const imgs = $$('[data-bp]');
    for (const img of imgs) {
      const id = img.dataset.bp;
      if (!id) continue;
      const rec = await idb.get('photo', id);
      if (rec && rec.enh) img.src = rec.enh;
    }
  }

  /* ================= 书 ================= */

  function viewBook() {
    if (!state.elder) return viewIntake();
    const pct = progress();
    return `
    <div class="screen">
      ${topbar('人生之书', `${state.stories.length} 个故事 · ${pct}%`, true)}
      <div class="book-wrap">
        <div class="book-3d"><div class="cover"><div class="t">${esc(state.elder.name)}</div><div class="s">人生之书</div></div></div>
        <div class="book-meta">
          <div class="t">${esc(bookTitle())}</div>
          <div class="s">${state.elder.birthYear || '—'} — 至今 · ${esc(state.elder.hometown || '')}</div>
          <div class="bar mt-12"><i style="width:${pct}%"></i></div>
          <div class="s mt-8">已成稿 ${pct}%</div>
        </div>
      </div>

      <div class="pad mt-24">
        <button class="btn block" data-act="nav" data-to="reader">${icon('book')} 预览成书</button>
        <div style="display:flex;gap:10px;margin-top:10px">
          <button class="btn ghost" style="flex:1" data-act="print">${icon('printer')} 打印 / 存 PDF</button>
          <button class="btn ghost" style="flex:1" data-act="nav" data-to="plan">${icon('plus')} 补一段</button>
        </div>
      </div>

      <div class="section-head"><div class="t">目录</div><div class="more">${chaptersDone()}/6 章</div></div>
      <div class="pad">
        ${QUESTION_BANK.chapters.map((c) => {
          const n = storiesOf(c.id).length;
          return `<div class="toc-row"><div class="no">${c.no}</div><div class="t">${c.title} · ${c.subtitle.split(' · ')[0]}</div><div class="n">${n ? `${n} 篇` : '—'}</div></div>`;
        }).join('')}
      </div>

      <div class="quote-card">这本书里，每一段文字都能回到原声。<br>扫码听到的，是他自己的声音。<small>关于《人生之书》</small></div>
      <div style="height:20px"></div>
      ${tabbar('book')}
    </div>`;
  }

  const cnNum = (n) => String(n).split('').map((d) => '〇一二三四五六七八九'[Number(d)]).join('');

  function viewReader() {
    const groups = QUESTION_BANK.chapters.map((c) => ({ c, list: storiesOf(c.id) })).filter((g) => g.list.length);
    const total = groups.reduce((n, g) => n + g.list.length, 0);
    let pno = 1;
    const PN = () => String(++pno).padStart(3, '0');

    // 短故事两篇一页，长故事单独一页，成书更紧凑
    const pages = [];
    groups.forEach((g) => {
      let i = 0;
      let first = true;
      while (i < g.list.length) {
        const items = [g.list[i]];
        let chars = g.list[i].summary.length;
        if (i + 1 < g.list.length && chars + g.list[i + 1].summary.length < 360) {
          items.push(g.list[i + 1]);
          i += 1;
        }
        pages.push({ c: g.c, items, first });
        i += 1;
        first = false;
      }
    });

    return `
    <div class="reader">
      <div class="reader-bar no-print">
        <button class="icon-btn" data-act="back">${icon('left')}</button>
        <div class="grow" style="flex:1"><div class="title" style="font-family:var(--serif);font-size:16px;font-weight:700">${esc(bookTitle())}</div><div class="sub" style="font-size:11px;color:var(--muted)">预览 · 共 ${total} 篇</div></div>
        <button class="icon-btn" data-act="print">${icon('printer')}</button>
      </div>

      <div class="book-page cover">
        <div class="inner">
          <div class="bp-eyebrow" style="color:#d6a563">人生之书 · ${cnNum(state.elder.birthYear || 1943)} — 至今</div>
          <div>
            <h1>${esc(state.elder.name)}<br>的人生之书</h1>
            <p style="color:#cbb995;font-size:12px;letter-spacing:.12em">${esc(state.elder.hometown || '')} · ${esc(state.elder.job || '')}</p>
          </div>
          <div style="font-size:10px;letter-spacing:.24em;color:#b7a382">时光留声机 · 忆起小队</div>
        </div>
      </div>

      <div class="book-page">
        <div class="bp-chapter">序</div>
        <h2>替他问，也替我们记住</h2>
        <p class="lead-p">这本书里的字，是从一次一次聊天里长出来的。问的人是他的孙女，答的人是他。有时候一个问题要问三遍，他才慢慢想起来；有时候他不愿意说，我们就换一个更轻的话题。</p>
        <p>书里的每一段，都对应着一段录音。翻到任何一页，扫一下角落的码，就能听见他亲口讲。</p>
        <p class="dedication">献给 ${esc(state.elder.name)}，<br>以及他还没有讲完的那些年。</p>
        <p style="text-align:right;margin-top:24px">—— ${esc(state.user || '我')}，${cnNum(new Date().getFullYear())} 年冬</p>
        <div class="bp-foot"><span>${esc(bookTitle())}</span><span>· 001 ·</span></div>
      </div>

      ${pages.map((p) => `
        <div class="book-page">
          ${p.first ? `<div class="bp-chapter">第 ${p.c.no} 章 · ${p.c.title}</div><h2 class="chapter-title">${esc(p.c.subtitle.split(' · ')[1] || p.c.title)}</h2>` : `<div class="bp-chapter">第 ${p.c.no} 章 · 续</div>`}
          ${p.items.map((s, si) => `
            <div class="story-block">
              <h3 class="story-title">${esc(s.title)}</h3>
              <p class="${p.first && si === 0 ? 'lead-p' : ''}">${esc(s.summary)}</p>
              <blockquote>“${esc(s.quote)}”</blockquote>
              ${s.photoId ? `<div class="bp-photo"><img data-bp="${s.photoId}" alt="老照片"></div>` : ''}
              <div class="story-meta">
                <span>${esc(s.meta || '')}</span>
                ${s.audioId ? '<div class="qr" style="width:48px;height:48px;border-width:4px"></div>' : ''}
              </div>
            </div>`).join('')}
          <div class="bp-foot"><span>${esc(bookTitle())}</span><span>· ${PN()} ·</span></div>
        </div>`).join('')}

      <div class="book-page">
        <div class="bp-chapter">尾声</div>
        <h2>扫码，听见他</h2>
        <p>实体书每一章的右下角都有一枚二维码。用手机扫一下，就能听到这一段对应的原声——不是合成的，是他当时说话的声音、停顿和笑。</p>
        <div style="display:flex;gap:18px;align-items:center;margin:22px 0">
          <div class="qr"></div>
          <div style="font-size:10px;line-height:2;color:#6b604f">扫码收听<br>《${esc(state.elder.name)}的人生之书》<br>全部原声</div>
        </div>
        <p style="text-align:center;font-family:var(--serif);font-size:15px;letter-spacing:.2em;color:#8a7a5f;margin-top:40px">${esc(currentChapter() ? '故事还在继续' : '愿这些故事，被慢慢讲下去')}</p>
        <div class="bp-foot"><span>时光留声机</span><span>· 完 ·</span></div>
      </div>
    </div>`;
  }

  /* ================= 我的 ================= */

  function viewMe() {
    if (!state.elder) return viewIntake();
    return `
    <div class="screen">
      ${topbar('我的', '家庭空间与设置', false)}
      <div class="pad">
        <div class="card pad" style="display:flex;align-items:center;gap:14px">
          <div class="avatar" style="width:52px;height:52px;font-size:20px">${esc((state.user || '我').slice(-1))}</div>
          <div style="flex:1">
            <div class="h3">${esc(state.user)}</div>
            <div class="small muted">${esc(state.family)} · ${state.stories.length} 个故事</div>
          </div>
          ${state.demo ? '<span class="tag">示例家庭</span>' : ''}
        </div>

        <div class="section-head" style="padding-left:0;padding-right:0"><div class="t">正在记录的人</div></div>
        <div class="card pad">
          <div style="display:flex;align-items:center;gap:12px">
            <div class="avatar" style="background:linear-gradient(150deg,#b07a3c,#8e5e2a)">${esc(state.elder.name.slice(0, 1))}</div>
            <div style="flex:1">
              <div class="h3">${esc(state.elder.name)}</div>
              <div class="small muted">${esc(state.elder.relation)} · ${state.elder.birthYear} 年生 · ${esc(state.elder.hometown)}</div>
            </div>
          </div>
          <div class="divider"></div>
          <div style="display:flex;justify-content:space-between;font-size:12.5px;color:var(--muted)">
            <span>访谈 ${state.sessions.length} 次</span><span>原声 ${totalMinutes()} 分钟</span><span>成稿 ${progress()}%</span>
          </div>
        </div>

        <div class="section-head" style="padding-left:0;padding-right:0"><div class="t">设置</div></div>
        <div class="card">
          <div class="toc-row" style="padding:14px 16px"><div class="t">AI 访谈导演</div><div class="n" id="ai-status">检查中…</div></div>
          <div class="toc-row" style="padding:14px 16px" data-act="export"><div class="t">导出故事（JSON）</div><div class="n">${icon('download')}</div></div>
          <div class="toc-row" style="padding:14px 16px" data-act="print"><div class="t">打印 / 存为 PDF</div><div class="n">${icon('printer')}</div></div>
          <div class="toc-row" style="padding:14px 16px;border-bottom:0" data-act="reset"><div class="t" style="color:var(--red)">清空，重新开始</div><div class="n">${icon('trash')}</div></div>
        </div>

        <p class="hint mt-16">时光留声机 · 忆起小队<br>替你问对问题，让爱不留遗憾。<br>所有录音与照片只保存在这台设备上。</p>
      </div>
      <div style="height:20px"></div>
      ${tabbar('me')}
    </div>`;
  }

  async function checkAI() {
    const el = $('#ai-status');
    if (!el) return;
    try {
      const r = await fetch('api/health');
      const d = await r.json();
      if (d.ai) { el.textContent = '已连接 DeepSeek'; el.style.color = 'var(--amber)'; state.aiEnabled = true; }
      else { el.textContent = '本地模式'; state.aiEnabled = false; }
    } catch (e) { el.textContent = '本地模式'; state.aiEnabled = false; }
  }

  /* ================= 交互 ================= */

  function openSheet(html) {
    sheetEl.innerHTML = `<div class="bar"></div>${html}`;
    sheetEl.classList.add('on');
    maskEl.classList.add('on');
  }
  function closeSheet() {
    sheetEl.classList.remove('on');
    maskEl.classList.remove('on');
  }
  maskEl.addEventListener('click', closeSheet);

  function confirmSheet(title, desc, okText, onOk, danger) {
    openSheet(`
      <div class="h2">${esc(title)}</div>
      <p class="small muted mt-8">${esc(desc)}</p>
      <div style="display:flex;gap:10px;margin-top:20px">
        <button class="btn ghost" style="flex:1" data-act="sheet-close">再想想</button>
        <button class="btn ${danger ? '' : 'amber'}" style="flex:1" data-act="sheet-ok">${esc(okText)}</button>
      </div>`);
    const ok = $('[data-act="sheet-ok"]', sheetEl);
    ok.onclick = () => { closeSheet(); onOk(); };
  }

  app.addEventListener('click', (e) => {
    const t = e.target.closest('[data-act]');
    if (!t) return;
    const act = t.dataset.act;

    if (act === 'nav') { closeSheet(); go(t.dataset.to); return; }
    if (act === 'back') {
      const backMap = { photoDetail: 'photos', cards: 'plan', reader: 'book' };
      go(backMap[view.name] || 'home');
      return;
    }
    if (act === 'locked') { toast('先完成前面的篇章，故事会更完整'); return; }
    if (act === 'start') {
      const id = t.dataset.chapter;
      startInterview(id);
      return;
    }
    if (act === 'probe') {
      if (!live || live.submitting) return;
      const text = t.dataset.text;
      live.usedProbes.add(text);
      live.probeCount = 2;
      ask(text, 'probe', '顺着刚才的话，再往下问一层');
      return;
    }
    if (act === 'mic') {
      if (!live) return;
      if (live.recording) { stopCapture().then(() => { if (live.finalText.trim().length > 1) submitAnswer(live.finalText); else toast('没听清，再说一次或改用打字'); }); }
      else beginCapture();
      return;
    }
    if (act === 'type') { $('#iv-text')?.classList.toggle('hidden'); $('#answer-text')?.focus(); return; }
    if (act === 'submit-text') { submitFromText(); return; }
    if (act === 'skip') {
      if (!live) return;
      if (live.recording) stopCapture();
      live.idx += 1; live.probeCount = 0;
      if (live.idx >= live.qs.length) { finishSession(false); return; }
      ask(live.qs[live.idx].q, 'main', '这个问题先放一放，换个轻松的');
      return;
    }
    if (act === 'finish-now') {
      confirmSheet('结束这次访谈？', '已经聊过的内容会整理成故事卡，收进书里。', '结束并整理', async () => {
        if (live && live.recording) await stopCapture();
        if (live && live.turns.some((x) => x.role === 'a' && x.text.length > 5)) finishSession(false);
        else toast('还没聊到可以成篇的内容');
      });
      return;
    }
    if (act === 'pause' || act === 'end-session' || act === 'save-quit') {
      confirmSheet('今天先到这儿？', '已经聊过的内容会保存下来，下次可以从这一章继续。', '保存并退出', async () => {
        if (live && live.recording) await stopCapture();
        if (live && live.turns.some((x) => x.role === 'a')) finishSession(false);
        else { if (timerId) { clearInterval(timerId); timerId = null; } live = null; go('plan'); }
      });
      return;
    }
    if (act === 'accept-cards') { acceptCards(); return; }
    if (act === 'toggle-keep') {
      const card = t.closest('[data-card]');
      const id = card?.dataset.card;
      const rec = (state.review || []).find((x) => x.id === id);
      if (rec) { rec.accepted = !rec.accepted; t.classList.toggle('on', rec.accepted); }
      return;
    }
    if (act === 'play') { playAudio(t.dataset.audio); return; }
    if (act === 'open-photo') { go('photoDetail', { id: t.dataset.id }); return; }
    if (act === 'del-photo') {
      confirmSheet('删除这张照片？', '删除后无法恢复，但不会影响已经写好的文字。', '删除', async () => {
        state.stories.forEach((s) => { if (s.photoId === t.dataset.id) s.photoId = null; });
        state.photos = state.photos.filter((x) => x.id !== t.dataset.id);
        save(); go('photos'); toast('已删除');
      }, true);
      return;
    }
    if (act === 'print') {
      closeSheet();
      if (view.name !== 'reader') {
        go('reader');
        setTimeout(() => window.print(), 500);
      } else {
        setTimeout(() => window.print(), 200);
      }
      return;
    }
    if (act === 'export') { exportJSON(); return; }
    if (act === 'reset') {
      confirmSheet('清空这个家庭？', '所有故事、录音和照片都会从这台设备删除。', '全部清空', () => {
        localStorage.removeItem(KEY);
        indexedDB.deleteDatabase('sgl_media');
        state = demoState();
        state.elder = null;
        state.stories = [];
        state.demo = false;
        state.photos = [];
        state.sessions = [];
        save();
        go('home');
        toast('已经清空，可以从头开始');
      }, true);
      return;
    }
    if (act === 'sheet-close') { closeSheet(); return; }
  });

  app.addEventListener('input', (e) => {
    const el = e.target.closest('[data-edit]');
    if (!el) return;
    const card = el.closest('[data-card]');
    const rec = (state.review || []).find((x) => x.id === card.dataset.card);
    if (!rec) return;
    rec[el.dataset.edit] = el.value;
    if (el.dataset.edit === 'summary') rec.quote = quoteFrom(el.value);
  });

  function submitFromText() {
    const ta = $('#answer-text');
    if (!ta) return;
    submitAnswer(ta.value);
  }

  function acceptCards() {
    const cards = (state.review || []).filter((c) => c.accepted);
    if (!cards.length) return toast('至少收下一个故事');
    state.stories.push(...cards.map((c) => ({ ...c, accepted: true })));
    state.review = [];
    state.demo = false;
    save();
    toast(`已收进书里 · ${cards.length} 个故事`);
    go('book');
  }

  function exportJSON() {
    const data = {
      elder: state.elder, stories: state.stories, photos: state.photos,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${state.elder.name}-人生之书.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast('已导出');
  }

  /* ================= 启动 ================= */

  function startInterview(chapterId) {
    live = createLive(chapterId);
    go('interview');
  }

  // 表单：新建长辈
  app.addEventListener('submit', (e) => {
    if (e.target.id !== 'intake-form') return;
    e.preventDefault();
    const f = new FormData(e.target);
    const name = String(f.get('name') || '').trim() || '爷爷';
    const realname = String(f.get('realname') || '').trim() || name;
    state = {
      version: 1, demo: false, family: '我的家', user: '我',
      elder: {
        id: uid(), name: realname, relation: name,
        birthYear: Number(f.get('birthYear')) || 1950,
        hometown: String(f.get('hometown') || '').trim() || '家乡',
        job: String(f.get('job') || '').trim() || '普通人',
        note: '',
      },
      stories: [], photos: [], sessions: [], aiEnabled: false,
    };
    save();
    go('plan');
    toast('提纲已经准备好了');
  });

  // 历史返回
  window.addEventListener('popstate', () => {
    if (live) { if (live.recording) stopCapture(); live = null; }
    render();
  });

  // 初次进入：检查 AI 状态
  fetch('api/health').then((r) => r.json()).then((d) => {
    state.aiEnabled = Boolean(d.ai);
    if (view.name === 'me') checkAI();
  }).catch(() => {});

  // 深链接（方便演示与截图）：?view=plan / interview&chapter=work ...
  const qp = new URLSearchParams(location.search);
  const deep = qp.get('view');
  if (deep === 'interview') {
    startInterview(qp.get('chapter') || 'work');
  } else if (deep === 'cards') {
    state.review = state.stories.slice(0, 2).map((s) => ({ ...s, id: uid(), audioId: null, accepted: true }));
    go('cards', { chapterId: qp.get('chapter') || 'work' });
  } else if (deep && ['home', 'plan', 'photos', 'book', 'reader', 'me', 'intake'].includes(deep)) {
    go(deep);
  } else {
    render();
  }

})();
