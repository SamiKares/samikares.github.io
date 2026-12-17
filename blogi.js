SKPage.register('blogi', ({signal}) => {
  const box = document.querySelector('.journal');
  const el = (tag, text, cls) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  };
  function link(label, href, cls) {
    const a = el('a',label,cls);
    a.href = href;
    return a;
  }
  function block(raw) {
    if (raw.startsWith('## ')) return el('h2',raw.slice(3));
    const p = el('p');
    let pos = 0;
    for (const m of raw.matchAll(/\[([^\]]+)\]\(([^\s)]+)\)/g)) {
      let url;
      try { url = new URL(m[2],location.href); } catch { continue; }
      if (!['http:','https:'].includes(url.protocol)) continue;
      p.append(raw.slice(pos,m.index),link(m[1],url.href));
      pos = m.index + m[0].length;
    }
    p.append(raw.slice(pos));
    return p;
  }
  function meta(post) {
    const small = el('small');
    const time = el('time',post.date.split('-').reverse().join('.'));
    time.dateTime = post.date;
    small.append(time,post.topic);
    return small;
  }
  async function render() {
    const res = await fetch('blogi.md',{cache:'no-cache',signal});
    if (!res.ok) throw Error();
    const raw = (await res.text()).replace(/\r/g,'').replace(/<!--[\s\S]*?-->/g,'');
    if (signal.aborted) return;
    const posts = [];
    for (const item of raw.split(/^# +/m).slice(1)) {
      const [title, info='', ...lines] = item.trim().split('\n');
      const [date,topic,id] = info.split('|').map(v=>v.trim());
      const parts = lines.join('\n').trim().split(/\n[ \t]*\n+/);
      if (!topic || !/^[a-z0-9-]+$/.test(id||'') || !/^\d{4}-\d\d-\d\d$/.test(date) || !parts[0] || posts.some(p=>p.id===id)) continue;
      posts.push({title,date,topic,id,parts});
    }
    if (!posts.length) throw Error();
    posts.sort((a,b)=>b.date.localeCompare(a.date));
    const id = new URL(location.href).searchParams.get('juttu');
    const post = posts.find(p=>p.id===id);
    const back = ()=>link('← Kaikki kirjoitukset','blogi.html','return');
    if (post) {
      document.title = post.title + ' — Sami Karesniemi';
      const article = el('article');
      article.append(meta(post),el('h1',post.title),...post.parts.map(block));
      box.replaceChildren(back(),article,back());
    } else {
      const title = el('h1','Blogi');
      title.append(el('b','.'));
      box.replaceChildren(el('div','Sami Karesniemi / Kirjoitukset','cover-specialty'),title);
      if (id) box.append(el('p','Kirjoitusta ei löytynyt. Valitse toinen alta.'));
      for (const p of posts) {
        const a = link('','blogi.html?juttu='+p.id,'entry');
        const text = el('div'), arrow = el('i','↗');
        arrow.setAttribute('aria-hidden','true');
        text.append(el('h2',p.title),el('p',block(p.parts[0]).textContent));
        a.append(meta(p),text,arrow);
        box.append(a);
      }
    }
  }
  window.blogReady = render().catch(()=>{
    if (!signal.aborted) box.prepend(el('p','Kirjoitusten lataus epäonnistui. Avaa sivu verkkopalvelimella tai lue tekstit alla olevasta linkistä.'));
  });
});
