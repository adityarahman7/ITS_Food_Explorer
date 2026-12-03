(function (root) {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const form = $('#auth-form');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const wrap = $('.auth-form-wrap');
  const motionTargets = '#auth-title, #auth-subtitle, .auth-role-picker, .auth-role-note, .auth-field, #auth-feedback, #auth-submit, .auth-preview-note, .auth-switch-prompt, .auth-guest-link, #auth-story-title, #auth-story-description, #auth-benefits';
  let currentMode = '', currentRole = '', animations = [], transitionId = 0;
  function stopMotion() {
    transitionId++;
    animations.forEach(animation => animation.cancel());
    animations = []; wrap.style.minHeight = '';
  }
  function transition(update, scrollToForm = false) {
    const enabled = !reduced.matches && Boolean(Element.prototype.animate) && !$('#akun').hidden;
    // Read the current visual positions before canceling an interrupted transition.
    const before = new Map();
    if (enabled) for (const element of document.querySelectorAll(motionTargets)) {
      const rect = element.getBoundingClientRect();
      if (rect.width && rect.height) before.set(element, { rect, text: element.textContent, opacity: getComputedStyle(element).opacity });
    }
    const height = wrap.getBoundingClientRect().height;
    const returnToTop = enabled && scrollToForm && $('.auth-mode-switch').getBoundingClientRect().top < 0;
    stopMotion(); update();
    if (!enabled) return;
    const token = transitionId;
    wrap.style.minHeight = `${Math.max(height, wrap.getBoundingClientRect().height)}px`;
    for (const element of document.querySelectorAll(motionTargets)) {
      const rect = element.getBoundingClientRect();
      if (!rect.width || !rect.height) continue;
      const previous = before.get(element);
      const dy = previous && !returnToTop ? previous.rect.top - rect.top : 0;
      const changed = previous?.text !== element.textContent;
      if (previous && Math.abs(dy) < .5 && !changed) continue;
      const fromOpacity = previous ? (changed ? .45 : Number(previous.opacity)) : 0;
      animations.push(element.animate([
        { opacity: fromOpacity, transform: `translateY(${previous ? dy : 6}px)` },
        { opacity: 1, transform: 'translateY(0)' }
      ], { duration: previous ? 280 : 240, delay: previous ? 0 : 55, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' }));
    }
    if (returnToTop) window.scrollTo({ top: 0, behavior: 'smooth' });
    const finished = animations.map(animation => animation.finished);
    Promise.allSettled(finished).then(() => {
      if (token !== transitionId) return;
      animations = []; wrap.style.minHeight = '';
    });
  }
  reduced.addEventListener('change', () => { if (reduced.matches) stopMotion(); });
  const copy = {
    customer: {
      title: 'Selera berbeda.<br>Tempatnya di sini.',
      description: 'Temukan pilihan makan di sekitar ITS dan simpan tempat yang ingin kamu coba.',
      benefits: ['Jelajahi kuliner sekitar kampus', 'Simpan tempat makan favoritmu', 'Tetap bebas menjelajah tanpa akun'],
      note: 'Akun customer untuk fitur pribadi. Tidak dapat menambah outlet atau mengelola menu.'
    },
    outlet: {
      title: 'Outletmu, lebih dekat<br>ke pelanggan.',
      description: 'Siapkan profil usahamu dan kenalkan pilihan menu ke pencari kuliner di sekitar ITS.',
      benefits: ['Kelola profil outlet milikmu', 'Perbarui menu, harga, dan foto', 'Kenalkan usahamu ke sekitar kampus'],
      note: 'Untuk mengelola outlet milikmu. Kepemilikan outlet perlu diverifikasi sebelum dipublikasikan.'
    }
  };
  function field(id, visible) {
    const element = $(id);
    element.hidden = !visible;
    const input = element.querySelector('input');
    input.disabled = !visible;
    input.required = visible;
  }
  function clearFeedback() {
    $('#auth-feedback').hidden = true;
    $('#auth-confirm-error').hidden = true;
    $('#auth-confirm').removeAttribute('aria-invalid');
    $('#auth-confirm').removeAttribute('aria-describedby');
  }
  function applyState(mode, role) {
    const register = mode === 'daftar';
    if (currentMode && currentMode !== mode) form.reset();
    currentMode = mode; currentRole = role; clearFeedback();
    form.elements.account_role.value = role;
    $('#akun').dataset.mode = mode;
    $('#akun').dataset.role = role;
    $('.auth-mode-switch').dataset.mode = mode;
    $('#auth-title').textContent = register ? 'Mulai dari sini.' : 'Selamat datang kembali.';
    $('#auth-subtitle').textContent = register ? (role === 'outlet' ? 'Buat akun pemilik dan siapkan profil outletmu.' : 'Buat akun untuk menyimpan pilihan kulinermu.') : (role === 'outlet' ? 'Masuk ke ruang kelola outletmu.' : 'Masuk untuk melanjutkan perjalanan kulinermu.');
    $('.auth-role-picker legend').textContent = register ? 'Aku ingin mendaftar sebagai' : 'Aku ingin masuk sebagai';
    $('#auth-story-title').innerHTML = copy[role].title;
    $('#auth-story-description').textContent = copy[role].description;
    $('#auth-benefits').replaceChildren(...copy[role].benefits.map(text => { const li = document.createElement('li'); li.textContent = text; return li; }));
    $('#auth-role-note').textContent = copy[role].note;
    field('#auth-name-field', register);
    field('#auth-outlet-field', register && role === 'outlet');
    field('#auth-confirm-field', register);
    $('#auth-forgot').hidden = register;
    $('#auth-password-hint').hidden = !register;
    $('#auth-password').minLength = register ? 8 : 1;
    $('#auth-password').autocomplete = register ? 'new-password' : 'current-password';
    $('#auth-password').setAttribute('aria-describedby', register ? 'auth-password-hint' : 'auth-role-note');
    $('#auth-password').placeholder = register ? 'Buat kata sandi' : 'Masukkan kata sandi';
    for (const button of form.querySelectorAll('[data-password-toggle]')) {
      $(`#${button.dataset.passwordToggle}`).type = 'password';
      button.setAttribute('aria-pressed', 'false');
      button.setAttribute('aria-label', button.dataset.passwordToggle === 'auth-confirm' ? 'Tampilkan konfirmasi kata sandi' : 'Tampilkan kata sandi');
    }
    $('#auth-submit').firstChild.textContent = register ? (role === 'outlet' ? 'Buat akun pemilik outlet ' : 'Buat akun customer ') : (role === 'outlet' ? 'Masuk sebagai pemilik ' : 'Masuk ');
    $('#auth-switch-copy').textContent = register ? 'Sudah punya akun?' : 'Belum punya akun?';
    $('#auth-switch-link').textContent = register ? 'Masuk di sini' : 'Daftar sekarang';
    $('#auth-switch-link').href = `#${register ? 'masuk' : 'daftar'}/${role}`;
    $('#auth-login-tab').href = `#masuk/${role}`;
    $('#auth-register-tab').href = `#daftar/${role}`;
    for (const [id, active] of [['#auth-login-tab', !register], ['#auth-register-tab', register]]) {
      if (active) $(id).setAttribute('aria-current', 'page'); else $(id).removeAttribute('aria-current');
    }
  }
  function render(mode, role) {
    mode = mode === 'daftar' ? 'daftar' : 'masuk';
    role = role === 'outlet' ? 'outlet' : 'customer';
    if (currentMode === mode && currentRole === role) return;
    if (!currentMode) { stopMotion(); applyState(mode, role); return; }
    transition(() => applyState(mode, role), currentMode !== mode);
  }
  function showFeedback(text) {
    transition(() => {
      clearFeedback(); $('#auth-feedback').textContent = text;
      $('#auth-feedback').hidden = false;
      $('#auth-feedback').focus({ preventScroll: true });
    });
  }
  form.addEventListener('change', event => {
    if (event.target.name === 'account_role') location.hash = `${currentMode}/${event.target.value}`;
  });
  form.addEventListener('input', clearFeedback);
  form.addEventListener('click', event => {
    const button = event.target.closest('[data-password-toggle]');
    if (!button) return;
    const input = $(`#${button.dataset.passwordToggle}`);
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    button.setAttribute('aria-pressed', String(show));
    button.setAttribute('aria-label', `${show ? 'Sembunyikan' : 'Tampilkan'} ${input.id === 'auth-confirm' ? 'konfirmasi kata sandi' : 'kata sandi'}`);
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (currentMode === 'daftar' && $('#auth-password').value !== $('#auth-confirm').value) {
      transition(() => {
        clearFeedback(); $('#auth-confirm-error').hidden = false;
        $('#auth-confirm').setAttribute('aria-invalid', 'true');
        $('#auth-confirm').setAttribute('aria-describedby', 'auth-confirm-error');
        $('#auth-confirm').focus();
      });
      return;
    }
    // UI only: never send, persist, or log credentials and never grant a role/session.
    showFeedback(currentMode === 'daftar' ? 'Pratinjau selesai. Belum ada akun yang dibuat atau data yang dikirim.' : 'Ini pratinjau formulir. Belum ada sesi login yang dibuat.');
    $('#auth-password').value = ''; $('#auth-confirm').value = '';
  });
  $('#auth-forgot').addEventListener('click', () => {
    showFeedback('Pemulihan kata sandi belum tersedia pada pratinjau ini. Belum ada email yang dikirim.');
  });
  function leave() {
    stopMotion();
    form.reset();
    $('#auth-password').type = 'password'; $('#auth-confirm').type = 'password';
    clearFeedback(); currentMode = ''; currentRole = '';
  }
  $('#auth-submit').disabled = false;
  root.FoodAuthUI = { render, leave };
})(globalThis);
