(async () => {
  const el = (tag, text, style) => { const e = document.createElement(tag); e.textContent = text || ''; if (style) e.style.cssText = style; return e };
  const box = el('div', '', 'position:fixed;inset:0;z-index:2147483647;overflow:auto;background:white;color:black;font:16px/1.4 system-ui,sans-serif;padding:16px;text-align:left');
  const status = el('p', 'Loading both cinemas…');
  box.append(status);
  document.body.append(box);
  try {
    const films = new Map();
    for (const [id, omni] of [[10010, false], [10038, true]]) {
      const reply = await fetch('/api/microservice/showings/cinemas/' + id + '/films');
      if (!reply.ok) throw new Error('Vue returned ' + reply.status);
      for (const f of (await reply.json()).result) {
        const groups = (f.showingGroups || []).filter(g => g.sessions && g.sessions.length);
        if (!groups.length || films.has(f.filmId)) continue;
        const labels = [f.filmAttributes || []].concat(groups.flatMap(g => g.sessions.map(s => s.attributes || []))).flat().map(a => a.name);
        films.set(f.filmId, {
          title: f.filmTitle, url: f.filmUrl, omni,
          dates: [...new Set(groups.map(g => g.date.slice(0, 10)))].sort(),
          event: labels.some(n => /Big Screen Event/.test(n)) || /^(NT Live|National Theatre Live|Met Opera|RBO|BTS )|LIVE VIEWING/i.test(f.filmTitle)
        });
      }
    }
    const day = s => new Date(s + 'T12:00:00Z');
    const short = s => day(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
    const ranges = dates => dates.reduce((out, d) => {
      const last = out[out.length - 1];
      if (last && day(d) - day(last[1]) === 864e5) last[1] = d; else out.push([d, d]);
      return out;
    }, []).map(([a, b]) => a === b ? short(a) : short(a) + ' – ' + short(b)).join(', ');
    const list = [...films.values()].sort((a, b) => a.dates[0].localeCompare(b.dates[0]) || a.title.localeCompare(b.title));

    const close = el('button', 'Close', 'float:right;font:inherit');
    close.onclick = () => box.remove();
    const toggle = el('input');
    toggle.type = 'checkbox';
    const label = el('label', '', 'display:block;margin:12px 0');
    label.append(toggle, ' Show opera, theatre and events');
    const rows = el('div');
    const draw = () => rows.replaceChildren(...list.filter(f => toggle.checked || !f.event).map(f => {
      const row = el('div', '', 'padding:10px 0;border-top:1px solid silver');
      const link = el('a', f.title, 'color:black;font-weight:600;text-decoration:underline');
      link.href = f.url;
      row.append(link);
      if (f.omni) row.append(el('span', ' · Omni only', 'color:darkorange;font-size:13px'));
      row.append(el('div', ranges(f.dates), 'color:dimgray;font-size:14px'));
      return row;
    }));
    toggle.onchange = draw;
    box.replaceChildren(close, el('b', 'On at Vue'), label, rows);
    draw();
  } catch (e) {
    status.textContent = 'Could not load listings: ' + e.message;
  }
})();
