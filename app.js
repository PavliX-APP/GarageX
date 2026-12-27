const KEY = 'garaz';
let cars = [];
try { cars = JSON.parse(localStorage.getItem(KEY)) || []; } catch { alert('Nie udało się odczytać danych.'); }
let tab = 'fuel';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const num = (n, d = 2) => Number(n).toLocaleString('pl-PL', {minimumFractionDigits: d, maximumFractionDigits: d});
const sum = a => a.reduce((s, x) => s + x.cost, 0);
const today = () => new Date().toLocaleDateString('sv');
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(cars)); }
  catch { alert('Brak miejsca w pamięci. Zapis się nie udał.'); }
}
const ICONS = {add:'M12 5v14M5 12h14', imp:'M12 4v11m-5-5 5 5 5-5M5 20h14', exp:'M12 15V4M7 9l5-5 5 5M5 20h14',
  set:'M4 7h16M4 12h16M4 17h16M9 5v4M15 10v4M8 15v4', edit:'M4 20l4-1L19 8l-3-3L5 16z', del:'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13'};
const fmt = d => d ? d.split('-').reverse().join('.') : '';
// DD.MM.RRRR -> RRRR-MM-DD, null gdy data nie istnieje
function iso(t) {
  if (!t) return '';
  const m = t.match(/^(\d\d)\.(\d\d)\.(\d{4})$/);
  if (!m) return null;
  const d = `${m[3]}-${m[2]}-${m[1]}`, x = new Date(d);
  return !isNaN(x) && x.toISOString().startsWith(d) ? d : null;
}
const clock = t => (t || '').replace(/^0/, '');
document.addEventListener('input', e => {
  if (!e.target.matches('[data-time]')) return;
  const n = e.target.value.replace(/\D/g, '').slice(0, 4);
  e.target.value = n.length > 2 ? n.slice(0, -2) + ':' + n.slice(-2) : n;
});
// Przewidywany przebieg: ostatnie tankowanie + średni odstęp z ostatnich 5
function guessKm(c) {
  const k = c.fuel.map(f => f.km).sort((a, b) => a - b).slice(-6);
  if (k.length < 2) return {km: mileage(c) || '', guessed: false};
  const next = Math.round(k[k.length - 1] + (k[k.length - 1] - k[0]) / (k.length - 1));
  return {km: Math.max(next, mileage(c)), guessed: next > mileage(c)};
}
function read(form) {
  const d = Object.fromEntries(new FormData(form));
  for (const el of form.querySelectorAll('[data-date]')) {
    d[el.name] = iso(el.value);
    if (d[el.name] === null) { alert('Wpisz poprawną datę: dzień, miesiąc, rok (DD.MM.RRRR).'); return null; }
  }
  const t = form.querySelector('[data-time]');
  if (t) {
    if (!/^([01]?\d|2[0-3]):[0-5]\d$/.test(t.value)) { alert('Wpisz poprawną godzinę, np. 9:10 lub 17:30.'); return null; }
    d[t.name] = t.value.padStart(5, '0');
  }
  return d;
}
document.addEventListener('input', e => {
  if (!e.target.matches('[data-date]')) return;
  const n = e.target.value.replace(/\D/g, '').slice(0, 8);
  e.target.value = [n.slice(0, 2), n.slice(2, 4), n.slice(4)].filter(Boolean).join('.');
});
document.addEventListener('click', e => {
  if (e.target.matches('[data-pick]')) { try { e.target.showPicker(); } catch {} }
});
document.addEventListener('change', e => {
  if (e.target.matches('[data-pick]') && e.target.value)
    e.target.closest('.date').querySelector('[data-date],[data-time]').value = e.target.type === 'time' ? clock(e.target.value) : fmt(e.target.value);
});
function screen(title, html, back, actions = []) {
  $('#top').innerHTML = (back ? '<button id="back" aria-label="Wróć">←</button>' : '') + `<span class="title">${esc(title)}</span>` + actions.map(([icon, label], i) =>
    `<button class="act" data-i="${i}"><svg viewBox="0 0 24 24"><path d="${ICONS[icon]}"/></svg>${label}</button>`).join('');
  document.querySelectorAll('.act').forEach(b => b.onclick = actions[b.dataset.i][2]);
  if (back) $('#back').onclick = back;
  $('#view').innerHTML = html;
  const v = $('#view');
  v.classList.remove('in'); void v.offsetWidth; v.classList.add('in');
  scrollTo(0, 0);
}
function field(name, label, type = 'text', value = '', extra = 'required') {
  if (type === 'date') { type = 'text'; value = fmt(value); extra += ' data-date inputmode="numeric" maxlength="10" placeholder="DD.MM.RRRR"'; }
  if (type === 'number') extra += ' step="any" min="0" inputmode="decimal"';
  const input = `<input name="${name}" type="${type}" value="${esc(value)}" ${extra}>`;
  if (extra.includes('data-time')) return `<label>${label}<span class="date">${input}<span class="cal">🕒<input type="time" data-pick value="${value.padStart(5, '0')}" aria-label="Wybierz godzinę"></span></span></label>`;
  if (!extra.includes('data-date')) return `<label>${label}${input}</label>`;
  return `<label>${label}<span class="date">${input}<span class="cal">📅<input type="date" data-pick value="${iso(value) || ''}" aria-label="Wybierz z kalendarza"></span></span></label>`;
}
function badge(date) {
  if (!date) return '<small>brak daty</small>';
  const d = Math.round((new Date(date) - new Date(today())) / 864e5);
  return `${new Date(date).toLocaleDateString('pl-PL')}<br><span class="tag ${d < 0 ? 'bad' : ''}">${d < 0 ? 'Po terminie' : d === 0 ? 'Dzisiaj' : 'Za ' + d + ' dni'}</span>`;
}
// Spalanie liczone między tankowaniami do pełna
function stats(car) {
  const list = [...car.fuel].sort((a, b) => a.km - b.km);
  let last = null, liters = 0, cost = 0, allL = 0, allKm = 0, allCost = 0;
  const per = {}, seg = {};
  for (const f of list) {
    liters += f.liters; cost += f.cost;
    if (!f.full) continue;
    if (last !== null && f.km > last) {
      per[f.id] = liters / (f.km - last) * 100;
      seg[f.id] = {cost, km: f.km - last};
      allL += liters; allCost += cost; allKm += f.km - last;
    }
    last = f.km; liters = 0; cost = 0;
  }
  return {per, seg, km: allKm, avg: allKm ? allL / allKm * 100 : 0, per100: allKm ? allCost / allKm * 100 : 0};
}
const mileage = c => Math.max(c.km, ...c.fuel.map(f => f.km), ...c.service.map(s => s.km || 0));

const month = c => sum(c.fuel.filter(f => f.date.startsWith(today().slice(0, 7))));
function home() {
  const exportData = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(cars)], {type: 'application/json'}));
    a.download = 'garaz-kopia.json'; a.click();
  };
  screen('Moje auta', cars.map(c => `<div class="card car" data-id="${esc(c.id)}">
    ${c.photo ? `<img src="${esc(c.photo)}" alt="">` : ''}
    <div><h2>${esc(c.name)}</h2><small>${esc(c.make)} ${esc(c.model)}, ${esc(c.year)} r.</small><br><b>${num(mileage(c), 0)} km</b><br>Paliwo w tym miesiącu: <b>${num(month(c))} zł</b></div></div>`).join('')
    || '<p>Nie masz jeszcze żadnego auta. Dodaj pierwsze.</p>', null,
    [['add', 'Dodaj', () => carForm()], ['imp', 'Import', () => $('#imp').click()], ['exp', 'Eksport', exportData], ['set', 'Ustawienia', settings]]);
  $('#view').insertAdjacentHTML('beforeend', '<input type="file" id="imp" accept=".json" hidden>');
  if (cars.length) $('#view').insertAdjacentHTML('afterbegin', `<div class="card hero">Paliwo w tym miesiącu, wszystkie auta<br><strong>${num(cars.reduce((a, c) => a + month(c), 0))} zł</strong></div>`);
  document.querySelectorAll('.car').forEach(el => el.onclick = () => show(el.dataset.id));
  $('#imp').onchange = async e => {
    try {
      const d = JSON.parse(await e.target.files[0].text());
      if (!Array.isArray(d) || !d.every(c => Array.isArray(c.fuel) && Array.isArray(c.service))) throw 0;
      if (confirm('Zastąpić obecne dane?')) { cars = d; save(); home(); }
    } catch { alert('To nie jest poprawna kopia danych.'); }
  };
}

function settings() {
  screen('Ustawienia', `<div class="card"><b>Dane aplikacji</b><p><small>Usuwa wszystkie auta, tankowania i serwisy z tego urządzenia. Wcześniej możesz zrobić eksport.</small></p>
    <button class="btn danger" id="wipe">Wyczyść wszystkie dane</button></div>`, home);
  $('#wipe').onclick = () => {
    if (confirm('Na pewno usunąć WSZYSTKIE dane? Tego nie da się cofnąć.')) { cars = []; save(); home(); }
  };
}
function carForm(car) {
  const c = car || {};
  const back = car ? () => show(car.id) : home;
  screen(car ? 'Edytuj pojazd' : 'Dodaj pojazd', `<form>
    <label>Zdjęcie<input type="file" name="file" accept="image/*"></label>
    <h3>Informacja</h3>${field('name','Nazwa','text',c.name)}
    <div class="row">${field('make','Marka','text',c.make)}${field('model','Model','text',c.model)}</div>
    <h3>Dane pojazdu</h3>${field('vin','VIN','text',c.vin,'maxlength="17"')}
    <div class="row">${field('year','Rok produkcji','number',c.year)}${field('km','Przebieg (km)','number',c.km)}</div>
    <label>Rodzaj paliwa<select name="type">${['Benzyna','Diesel','LPG','Hybryda'].map(t => `<option ${t === c.type ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <div class="row">${field('cap','Pojemność (l)','number',c.cap,'')}${field('power','Moc (KM)','number',c.power,'')}</div>
    <h3>Przypomnienia</h3>${field('tech','Następne badanie techniczne','date',c.tech,'')}${field('oc','Koniec ubezpieczenia','date',c.oc,'')}
    <button class="btn">Zapisz</button></form>`, back);
  $('form').onsubmit = async e => {
    e.preventDefault();
    const data = read(e.target);
    if (!data) return;
    const {file, ...d} = data;
    d.km = +d.km;
    if (file.size) {
      try {
        const img = await createImageBitmap(file), k = Math.min(1, 700 / img.width);
        const cv = document.createElement('canvas');
        cv.width = img.width * k; cv.height = img.height * k;
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        d.photo = cv.toDataURL('image/jpeg', .8);
      } catch { return alert('Nie udało się wczytać zdjęcia.'); }
    }
    if (car) Object.assign(car, d);
    else cars.push({id: Date.now().toString(36), fuel: [], service: [], ...d});
    save(); car ? show(car.id) : home();
  };
}

function show(id) {
  const c = cars.find(x => x.id === id), s = stats(c);
  const total = sum(c.fuel) + sum(c.service);
  const items = [...c[tab]].sort((a, b) => b.date.localeCompare(a.date) || (b.time || '').localeCompare(a.time || '') || b.km - a.km).map(x => `<div class="card">
    <button class="x" data-del="${esc(x.id)}">Usuń</button>
    <b>${tab === 'fuel' ? num(x.liters, 1) + ' L' : esc(x.desc)}, ${num(x.cost)} zł</b><br>
    <small>${fmt(esc(x.date))}${x.time ? ' ' + esc(clock(x.time)) : ''}${x.km ? ', ' + num(x.km, 0) + ' km' : ''}
    ${tab === 'fuel' ? (x.full ? ', do pełna' : '') + (s.per[x.id] ? '<br>' + num(s.per[x.id]) + ' l/100 km' : '') : '<br>' + esc(x.shop) + ' ' + esc(x.part)}</small></div>`).join('');
  screen(c.name, `<div class="tabs"><button data-tab="fuel">Tankowania</button><button data-tab="service">Serwisy</button></div>
    <div class="card">Aktualny przebieg: <b>${num(mileage(c), 0)} km</b>
      <div class="row"><p>Badanie techniczne<br>${badge(c.tech)}</p><p>Ubezpieczenie<br>${badge(c.oc)}</p></div></div>
    <div class="card row"><div><small>Śr. spalanie</small><br>${num(s.avg)} l/100 km</div><div><small>Paliwo na 100 km</small><br>${num(s.per100)} zł</div>
      <div><small>Tankowania razem</small><br>${num(sum(c.fuel))} zł</div><div><small>Serwisy razem</small><br>${num(sum(c.service))} zł</div>
      <div><small>Wszystkie koszty</small><br>${num(total)} zł</div></div>
    <div class="quick">${[['fuel','⛽','Tankowanie'],['service','🔧','Serwis'],['stats','📊','Statystyki'],['rem','🔔','Terminy'],['info','📋','Szczegóły'],['km','✏️','Przebieg']].map(([a, i, t]) => `<button data-act="${a}"><span>${i}</span>${t}</button>`).join('')}</div>
    ${items || '<p>Brak wpisów.</p>'}`, home, [['edit', 'Edytuj', () => carForm(c)], ['del', 'Usuń', () => {
      if (confirm('Usunąć auto i całą historię?')) { cars = cars.filter(x => x !== c); save(); home(); }
    }]]);
  document.querySelectorAll('[data-tab]').forEach(b => {
    b.classList.toggle('on', b.dataset.tab === tab);
    b.onclick = () => { tab = b.dataset.tab; show(id); };
  });
  document.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
    if (confirm('Usunąć ten wpis?')) { c[tab] = c[tab].filter(x => x.id !== b.dataset.del); save(); show(id); }
  });
  document.querySelectorAll('[data-act]').forEach(b => b.onclick = () => {
    const a = b.dataset.act;
    if (a === 'fuel' || a === 'service') { tab = a; entryForm(c); }
    else if (a === 'stats') statsScreen(c);
    else if (a === 'info') info(c);
    else quickForm(c, a);
  });
}

function entryForm(c) {
  const fuel = tab === 'fuel';
  const guess = guessKm(c);
  screen(fuel ? 'Dodaj tankowanie' : 'Dodaj serwis', `<form class="card">
    ${fuel ? field('km','Aktualny przebieg (km)','number',guess.km) + (guess.guessed ? '<small>To tylko szacunek. Sprawdź licznik i popraw.</small>' : '') + field('liters','Ilość paliwa (l)','number')
      + '<div class="row">' + field('price','Cena za litr','number','','') + field('cost','lub koszt','number','','') + '</div>'
      + '<label><input type="checkbox" name="full" checked>Tankowanie do pełna</label>'
    : field('desc','Opis') + field('cost','Koszt (zł)','number') + field('km','Przebieg (km), opcjonalnie','number','','')
      + field('shop','Warsztat, opcjonalnie','text','','') + field('part','Numer katalogowy, opcjonalnie','text','','')}
    ${field('date','Data','date',today())}${fuel ? field('time','Godzina','text',clock(new Date().toTimeString().slice(0, 5)),'required data-time inputmode="numeric" maxlength="5"') : ''}<button class="btn">Zapisz</button></form>`, () => show(c.id));
  if (fuel) {
    const price = $('[name=price]'), cost = $('[name=cost]');
    $('form').oninput = () => { cost.disabled = price.value !== ''; price.disabled = cost.value !== ''; };
  }
  $('form').onsubmit = e => {
    e.preventDefault();
    const d = read(e.target);
    if (!d) return;
    d.km = +d.km; d.id = Date.now().toString(36);
    const now = mileage(c);
    if (fuel && d.km < now) return alert(`Przebieg nie może być niższy niż aktualny (${num(now, 0)} km).`);
    if (!fuel && d.km && d.km < now && !confirm(`Podany przebieg (${num(d.km, 0)} km) jest niższy niż aktualny (${num(now, 0)} km). Czy na pewno się zgadza?`)) return;
    if (fuel) {
      d.liters = +d.liters; d.full = !!d.full;
      d.cost = +d.cost || d.liters * +d.price;
      if (!d.liters || !d.cost) return alert('Podaj ilość paliwa oraz cenę za litr lub koszt.');
    } else d.cost = +d.cost;
    c[tab].push(d); save(); show(c.id);
  };
}
function quickForm(c, a) {
  screen(a === 'km' ? 'Zaktualizuj przebieg' : 'Terminy', `<form class="card">${a === 'km'
    ? field('km','Aktualny przebieg (km)','number',mileage(c))
    : field('tech','Badanie techniczne','date',c.tech,'') + field('oc','Koniec ubezpieczenia','date',c.oc,'')}
    <button class="btn">Zapisz</button></form>`, () => show(c.id));
  $('form').onsubmit = e => {
    e.preventDefault();
    const d = read(e.target);
    if (!d) return;
    if (a === 'km') {
      d.km = +d.km;
      if (d.km < mileage(c)) return alert('Przebieg nie może być niższy niż obecny. Błędny wpis usuń z historii.');
    }
    Object.assign(c, d); save(); show(c.id);
  };
}
function info(c) {
  const rows = [['Marka',c.make],['Model',c.model],['VIN',c.vin],['Rok',c.year],['Paliwo',c.type],['Pojemność (l)',c.cap],['Moc (KM)',c.power]];
  screen('Szczegóły', `<div class="card">${rows.map(([k, v]) => `<p><small>${k}</small><br>${esc(v || 'brak')}</p>`).join('')}</div>`, () => show(c.id));
}
function chart(title, data, unit, color) {
  const rows = Object.entries(data).sort().slice(-12);
  const max = Math.max(...rows.map(r => r[1]), 1);
  return `<div class="card"><b>${title}</b>${rows.map(([k, v]) => `<div class="bar"><small>${esc(k.split('-').reverse().join('.'))}</small>
    <div><i style="width:${v / max * 100}%;background:${color}"></i></div><small>${num(v)} ${unit}</small></div>`).join('') || '<p>Brak danych.</p>'}</div>`;
}
function statsScreen(c, range = '') {
  const inRange = x => x.date.startsWith(range);
  const fuel = c.fuel.filter(inRange), service = c.service.filter(inRange);
  const s = stats(c);
  const before = range ? [...c.fuel, ...c.service].filter(x => x.date < range && x.km).map(x => x.km) : [];
  const kms = [...fuel, ...service].map(x => x.km).filter(Boolean);
  if (before.length && kms.length) kms.push(Math.max(...before));
  const dist = kms.length > 1 ? Math.max(...kms) - Math.min(...kms) : 0;
  const segs = fuel.map(f => s.seg[f.id]).filter(Boolean);
  const segKm = segs.reduce((a, x) => a + x.km, 0);
  const fk = segKm ? sum(segs) / segKm : 0, sk = dist ? sum(service) / dist : 0;
  const group = list => list.reduce((o, x) => (o[x.date.slice(0, 7)] = (o[x.date.slice(0, 7)] || 0) + x.cost, o), {});
  const cons = Object.fromEntries(fuel.filter(f => s.per[f.id]).map(f => [f.date, s.per[f.id]]));
  const vals = fuel.map(f => s.per[f.id]).filter(Boolean);
  const y = today().slice(0, 4);
  screen('Statystyki', `<select id="range">${[['','Cały okres'],[y,'Ten rok'],[today().slice(0, 7),'Ten miesiąc'],[String(y - 1),'Poprzedni rok']].map(([v, t]) => `<option value="${v}" ${v === range ? 'selected' : ''}>${t}</option>`).join('')}</select><br><br>
    <div class="card hero">Koszt 1 km (paliwo i serwis)<br><strong>${dist ? num(fk + sk) + ' zł' : 'za mało danych'}</strong><br>
      ${dist ? `Paliwo ${num(fk)} zł, serwis ${num(sk)} zł, dystans ${num(dist, 0)} km` : ''}</div>
    <div class="card row"><div><small>Najniższe spalanie</small><br>${vals.length ? num(Math.min(...vals)) : 'brak'}</div>
      <div><small>Najwyższe spalanie</small><br>${vals.length ? num(Math.max(...vals)) : 'brak'}</div></div>
    ${chart('Paliwo miesięcznie', group(fuel), 'zł', '#aec6ff')}${chart('Serwisy miesięcznie', group(service), 'zł', '#70dc8c')}
    ${chart('Spalanie (l/100 km)', cons, '', '#55d6e8')}`, () => show(c.id));
  $('#range').onchange = e => statsScreen(c, e.target.value);
}
home();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
