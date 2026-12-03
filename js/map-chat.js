(function (root) {
  'use strict';
  let callbacks, currentCriteria = null, history = [], controller = null;
  let devicePosition = null, accuracy = null, distanceOrigin = null;
  const messages = [], $ = selector => document.querySelector(selector);
  const esc = value => root.FoodCatalog.escape(value);
  const money = amount => 'Rp' + new Intl.NumberFormat('id-ID').format(amount);
  const number = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });
  const smallScreen = () => window.matchMedia('(max-width: 999px)').matches;
  const deviceReference = /\b(?:(?:dari|di|dekat|sekitar)\s+(?:sekitar\s+)?sini|(?:(?:dari|dekat|sekitar|di)\s+)?(?:lokasi|posisi|tempat)(?:ku|\s+(?:saya|aku|gue|gua|saat\s+ini|sekarang)))\b/i;
  const campusReference = /\b(?:dari|dekat|sekitar)\s+(?:titik\s+acuan\s+)?(?:kampus\s+)?(?:its|kampus)\b/i;
  const distanceMeasure = /\b(\d+(?:[.,]\d+)?)\s*(kilometer|km|meter|m)\b/i;
  const radiusLimit = /\b(?:maks(?:imum|imal)?|paling\s+jauh|radius|dalam(?:\s+(?:radius|jarak))?)\s*$/i;

  function formatDistance(km) {
    return km < 1 ? `${number.format(Math.round(km * 1000))} m` : `${number.format(km)} km`;
  }

  function locationStatus(text) { $('#map-chat-location-status').textContent = text; }

  function readDeviceLocation(maximumAge) {
    return new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(({ coords }) => {
        const position = root.FoodCatalog.coordinates(coords.latitude, coords.longitude);
        if (!position) { reject(new Error('Lokasi belum tersedia')); return; }
        resolve({ position, accuracy: Math.ceil(coords.accuracy) });
      }, reject, { enableHighAccuracy: true, timeout: 12000, maximumAge });
    });
  }

  function updateDeviceLocation(fix) {
    devicePosition = fix.position; accuracy = fix.accuracy;
    locationStatus(`Lokasi aktif · akurasi sekitar ${number.format(accuracy)} m.`);
  }

  function disableLocation() {
    devicePosition = null; accuracy = null;
    $('#map-chat-location').textContent = 'Gunakan lokasi saya';
    reset();
  }

  function locationError(error) {
    return error.code === 1 ? 'Izin lokasi ditolak. Izinkan lokasi di pengaturan situs untuk mencobanya.' : 'Lokasi belum tersedia. Coba lagi.';
  }

  async function toggleLocation() {
    const button = $('#map-chat-location');
    if (devicePosition) {
      disableLocation();
      locationStatus('Lokasi dinonaktifkan.');
      return;
    }
    if (!navigator.geolocation) {
      locationStatus('Lokasi perangkat tidak tersedia di browser ini.');
      return;
    }
    button.disabled = true;
    locationStatus('Menunggu lokasi perangkat…');
    try {
      const fix = await readDeviceLocation(0);
      button.textContent = 'Matikan lokasi';
      updateDeviceLocation(fix);
      callbacks.renderLocation();
    } catch (error) {
      locationStatus(locationError(error));
    } finally {
      button.disabled = false;
    }
  }

  function prepareQuery(query, fromDevice) {
    const measure = fromDevice && query.match(distanceMeasure);
    let radius = null;
    if (measure) {
      const [, amount, units] = measure;
      const km = Number(amount.replace(',', '.')) / (/^m/i.test(units) ? 1000 : 1);
      if (km <= 100) {
        if (radiusLimit.test(query.slice(0, measure.index))) radius = km;
        query = query.replace(distanceMeasure, `${km} km`);
      }
    }
    // The AI already understands radius and proximity around ITS; use the requested origin only in the browser.
    return { query: query.replace(deviceReference, measure ? 'dari ITS' : 'dekat ITS'), radius };
  }

  function search(places) {
    if (!currentCriteria) return places;
    const results = root.FoodCatalog.search(places, root.FoodAI.toSearch(currentCriteria), distanceOrigin);
    return root.FoodCatalog.sort(results, currentCriteria.sort, distanceOrigin);
  }

  function deviceDistanceText(place, origin = distanceOrigin) {
    if (!origin) return '';
    const km = root.FoodCatalog.distanceFrom(place, origin);
    return km === null ? '' : `${formatDistance(km)} dari lokasimu`;
  }

  function setOpen(open, focus = false) {
    $('#toggle-map-chat').setAttribute('aria-expanded', String(open));
    root.FoodMotion.setPanel($('#map-chat-panel'), open, () => {
      $('#map-chat-panel').hidden = !open;
      $('#peta').classList.toggle('map-chat-open', open);
      if (open) {
        callbacks?.closeSearch();
        requestAnimationFrame(() => { $('#map-chat-messages').scrollTop = $('#map-chat-messages').scrollHeight; });
      }
      if (focus) (open ? $('#map-chat-input') : $('#toggle-map-chat')).focus({ preventScroll: true });
    });
  }

  function appendMessage(role, text, results = [], criteria = null, origin = null) {
    const article = document.createElement('div');
    article.className = `map-chat-message map-chat-${role}`;
    const paragraph = document.createElement('p'); paragraph.textContent = text; article.append(paragraph);
    if (results.length) {
      const cards = document.createElement('div'); cards.className = 'map-chat-cards';
      for (const place of results.slice(0, 5)) {
        const matchingMenus = criteria && (criteria.queryKind === 'food' || criteria.minPrice !== null || criteria.maxPrice !== null)
          ? place.menu.filter(menu => root.FoodCatalog.search([{ ...place, menu: [menu] }], root.FoodAI.toSearch(criteria), origin).length).sort((a, b) => a.price - b.price) : [];
        const priceCaption = matchingMenus.length ? `${matchingMenus[0].name} · ${money(matchingMenus[0].price)}` : callbacks.rangePrice(place);
        const card = document.createElement('button'); card.type = 'button'; card.className = 'map-chat-result';
        card.setAttribute('aria-label', `Lihat pada peta: ${place.name}`);
        const distanceCaption = deviceDistanceText(place, origin);
        card.innerHTML = `${callbacks.photo(place)}<span><strong>${esc(place.name)}</strong><small>${esc(place.area)}</small><small>${esc(priceCaption)}</small>${distanceCaption ? `<small>${esc(distanceCaption)}</small>` : ''}</span><span class="map-chat-arrow" aria-hidden="true">↗</span>`;
        card.addEventListener('click', () => {
          currentCriteria = root.FoodAI.validate(criteria);
          distanceOrigin = origin;
          callbacks.applyCriteria();
          updateSummary(); callbacks.selectPlace(place.id);
          if (smallScreen()) setOpen(false);
        });
        cards.append(card);
      }
      article.append(cards);
      if (results.length > 5) {
        const more = document.createElement('button'); more.type = 'button'; more.className = 'map-chat-more secondary'; more.textContent = `Lihat semua ${results.length} outlet di peta`;
        more.addEventListener('click', () => {
          currentCriteria = root.FoodAI.validate(criteria);
          distanceOrigin = origin;
          setOpen(false, true); callbacks.applyCriteria(); updateSummary();
        }); article.append(more);
      }
    }
    messages.push(article); $('#map-chat-messages').append(article);
    while (messages.length > 16) messages.shift().remove();
    $('#map-chat-messages').scrollTop = $('#map-chat-messages').scrollHeight;
  }

  function updateSummary() {
    $('#map-chat-active').hidden = !currentCriteria;
    $('#clear-map-chat').hidden = !currentCriteria;
    if (!currentCriteria) return;
    const c = currentCriteria;
    const origin = distanceOrigin ? 'lokasimu' : 'ITS';
    $('#map-chat-summary').textContent = [c.query, c.category, ...c.campusAreas, ...c.areas, ...c.facilities,
      c.minPrice !== null ? `≥ ${money(c.minPrice)}` : '', c.maxPrice !== null ? `≤ ${money(c.maxPrice)}` : '',
      c.maxDistanceKm !== null ? `${formatDistance(c.maxDistanceKm)} dari ${origin}` : '',
      ({ nearest: `Terdekat dari ${origin}`, price: 'Harga terendah', rating: 'Rating tertinggi' })[c.sort]].filter(Boolean).join(' · ') || 'Semua outlet';
  }

  function setBusy(busy) {
    $('#send-map-chat').disabled = busy;
    $('#map-chat-input').disabled = busy;
    $('#map-chat-form').setAttribute('aria-busy', String(busy));
    $('#map-chat-progress').hidden = !busy;
    $('#map-chat-messages').scrollTop = $('#map-chat-messages').scrollHeight;
  }

  function release(announce = true) {
    const hadCriteria = Boolean(currentCriteria);
    controller?.abort(); controller = null; setBusy(false);
    currentCriteria = distanceOrigin = null; history = []; updateSummary();
    if (hadCriteria && announce) appendMessage('assistant', 'Pencarian manual aktif. Filter chat sebelumnya dilepas; kamu bisa mulai percakapan baru kapan saja.');
  }

  function reset() {
    release(false); messages.splice(0); $('#map-chat-messages').replaceChildren();
    $('#map-chat-input').value = ''; callbacks.applyCriteria();
    appendMessage('assistant', 'Mau makan apa di sekitar ITS? Coba “ayam maksimal 15 ribu”, lalu lanjutkan “yang di luar kampus saja”. Aku akan menyaring outlet di peta sesuai data yang tersedia.');
  }

  async function submit(event) {
    event.preventDefault();
    const query = $('#map-chat-input').value.trim();
    if (!query || query.length > 300 || controller) return;
    if (!callbacks.isReady()) { appendMessage('assistant', 'Katalog belum siap. Coba lagi setelah data selesai dimuat.'); return; }
    const asksFromHere = deviceReference.test(query);
    if (asksFromHere && !devicePosition) {
      locationStatus('Pilih Gunakan lokasi saya, lalu kirim ulang pesanmu.');
      $('#map-chat-location').focus({ preventScroll: true });
      return;
    }
    const fromDevice = asksFromHere || Boolean(distanceOrigin && !campusReference.test(query));
    const prepared = prepareQuery(query, fromDevice);
    appendMessage('user', query); $('#map-chat-input').value = '';
    let endpoint;
    const local = ['localhost', '127.0.0.1'].includes(location.hostname), configured = root.FOOD_AI_CONFIG?.endpoint || '';
    try {
      endpoint = new URL(configured || '/api/search', location.href);
      if ((!configured && !local) || (endpoint.protocol !== 'https:' && !(local && endpoint.origin === location.origin))) throw new Error();
    } catch { appendMessage('assistant', 'AI belum aktif pada alamat website ini. Kamu tetap bisa memakai pencarian dan kategori di peta.'); return; }
    const active = new AbortController(); controller = active; setBusy(true);
    const timer = setTimeout(() => active.abort(), 24000);
    const body = { query: prepared.query };
    if (currentCriteria) body.context = { criteria: currentCriteria, history: history.slice(-4) };
    try {
      const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'omit', body: JSON.stringify(body), signal: active.signal });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'AI_UNAVAILABLE');
      const criteria = root.FoodAI.validate(payload.criteria);
      if (controller !== active) return;
      clearTimeout(timer);
      if (prepared.radius !== null) criteria.maxDistanceKm = prepared.radius;
      if (asksFromHere && criteria.sort === 'relevant') criteria.sort = 'nearest';
      const usesDistance = criteria.maxDistanceKm !== null || criteria.sort === 'nearest';
      if (fromDevice && usesDistance) {
        try {
          const fix = await readDeviceLocation(15000);
          if (controller !== active) return;
          updateDeviceLocation(fix);
        } catch (error) {
          if (controller !== active) return;
          if (error.code === 1) disableLocation();
          locationStatus(locationError(error));
          $('#map-chat-input').value = query;
          return;
        }
      }
      distanceOrigin = fromDevice && usesDistance ? devicePosition : null;
      currentCriteria = criteria; history.push(prepared.query); history = history.slice(-4);
      const results = search(callbacks.getPlaces());
      callbacks.applyCriteria(); updateSummary();
      const notes = [];
      if (criteria.minPrice !== null || criteria.maxPrice !== null) notes.push('Harga memakai menu ilustratif; outlet tanpa data harga tidak disertakan.');
      if (criteria.facilities.length) notes.push('Fasilitas hanya dicocokkan jika tercatat di katalog.');
      if (usesDistance) notes.push(distanceOrigin ? 'Jarak diperkirakan secara garis lurus dari lokasimu.' : 'Jarak diukur garis lurus dari titik acuan ITS.');
      if (distanceOrigin && criteria.maxDistanceKm !== null && accuracy > criteria.maxDistanceKm * 1000) notes.push('Akurasi lokasi lebih lebar dari radius pencarian. Coba aktifkan ulang lokasi di area terbuka atau perbesar radius.');
      if (criteria.unsupported.length) notes.push(`Belum dapat dipastikan: ${criteria.unsupported.join(', ')}. Hasil mengikuti syarat lain yang dapat diperiksa.`);
      const intro = results.length ? `Ada ${results.length} outlet yang cocok. ${results.length > 5 ? 'Berikut lima pilihan; semua hasil ditandai di peta.' : 'Klik kartu untuk melihat lokasinya di peta.'}` : 'Belum ada outlet yang cocok pada data kita. Coba longgarkan syarat atau Mulai ulang; data menu, harga, dan fasilitas belum lengkap.';
      appendMessage('assistant', [intro, ...notes].join('\n\n'), results, criteria, distanceOrigin);
    } catch (error) {
      if (controller !== active) return;
      const text = root.FoodAI.errorMessage(active.signal.aborted ? 'AI_TIMEOUT' : error.message);
      appendMessage('assistant', `${text} Hasil peta sebelumnya tetap tersedia. Kamu bisa memakai pencarian manual di peta.`);
    } finally {
      clearTimeout(timer);
      if (controller === active) { controller = null; setBusy(false); if (!$('#map-chat-panel').hidden && !$('#peta').hidden) $('#map-chat-input').focus({ preventScroll: true }); }
    }
  }

  root.FoodMapChat = {
    get criteria() { return currentCriteria; },
    get devicePosition() { return devicePosition; },
    get distanceOrigin() { return distanceOrigin; },
    setOpen, release, search, deviceDistanceText,
    init(options) {
      callbacks = options; reset();
      setOpen(false);
      $('#map-chat-form').addEventListener('submit', submit);
      $('#map-chat-location').addEventListener('click', toggleLocation);
      $('#toggle-map-chat').addEventListener('click', () => setOpen(true, true));
      $('#close-map-chat').addEventListener('click', () => setOpen(false, true));
      $('#clear-map-chat').addEventListener('click', reset);
      document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !$('#peta').hidden && !$('#map-chat-panel').hidden) setOpen(false, true);
      });
    }
  };
})(globalThis);
