// profile.js – avatar editor, persistence, and HUD wiring
window.addEventListener('DOMContentLoaded', () => {
  const STORAGE_KEY = 'cyberdrift_profile';

  // ---------- Canvas drawing ----------
  function drawAvatar(ctx, opts) {
    const {hairStyle, hairColor, skinColor, eyeColor} = opts;
    ctx.clearRect(0, 0, 128, 128);
    // Skin
    ctx.fillStyle = skinColor;
    ctx.fillRect(32, 48, 64, 64);
    // Eyes
    ctx.fillStyle = eyeColor;
    ctx.fillRect(48, 68, 12, 12);
    ctx.fillRect(68, 68, 12, 12);
    // Hair (simple shapes)
    ctx.fillStyle = hairColor;
    if (hairStyle === 'short') {
      ctx.fillRect(32, 40, 64, 12);
    } else if (hairStyle === 'long') {
      ctx.fillRect(32, 30, 64, 22);
    } else if (hairStyle === 'mohawk') {
      ctx.fillRect(56, 20, 16, 30);
    } else if (hairStyle === 'bald' || hairStyle === 'none') {
      // No hair drawn
    } else if (hairStyle === 'ponytail') {
      // Simple ponytail at the back
      ctx.fillRect(48, 20, 32, 20);
    } else if (hairStyle === 'afro') {
      // Simple afro shape
      ctx.beginPath();
      ctx.arc(64, 45, 30, 0, Math.PI * 2);
      ctx.fill();
    } else if (hairStyle === 'braids') {
      // Three simple braids
      ctx.fillRect(38, 20, 8, 30);
      ctx.fillRect(52, 20, 8, 30);
      ctx.fillRect(66, 20, 8, 30);
    }
  }

  // ---------- Load / Save ----------
  function loadProfile() {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    try { return JSON.parse(raw); } catch { return null; }
  }

  function saveProfile(profile) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  }

  // ---------- UI elements ----------
  const modal = document.getElementById('profileModal');
  const openBtn = document.getElementById('profileBtn');
  const closeBtn = modal ? modal.querySelector('.close') : null;
  const canvas = document.getElementById('avatarCanvas');
  const ctx = canvas ? canvas.getContext('2d') : null;

  const selectors = {
    hairStyle: document.getElementById('hairStyleSelect'),
    hairColor: document.getElementById('hairColorPicker'),
    skinColor: document.getElementById('skinColorPicker'),
    eyeColor: document.getElementById('eyeColorPicker'),
    name: document.getElementById('playerNameInput')
  };
  const saveBtn = document.getElementById('saveProfileBtn');
  const hudImg = document.getElementById('avatarImg');
  const hudName = document.getElementById('playerNameDisplay');

  // Initialise from storage (or defaults)
  const stored = loadProfile() || {
    name: 'Player',
    hairStyle: 'short',
    hairColor: '#000000',
    skinColor: '#f5c6a5',
    eyeColor: '#3399ff',
    avatarData: null
  };
  if (selectors.hairStyle) selectors.hairStyle.value = stored.hairStyle;
  if (selectors.hairColor) selectors.hairColor.value = stored.hairColor;
  if (selectors.skinColor) selectors.skinColor.value = stored.skinColor;
  if (selectors.eyeColor) selectors.eyeColor.value = stored.eyeColor;
  if (selectors.name) selectors.name.value = stored.name;
  if (ctx) drawAvatar(ctx, stored);
  const initialData = stored.avatarData || (canvas ? canvas.toDataURL() : '');
  if (hudImg) hudImg.src = initialData;
  if (hudName) hudName.textContent = stored.name;

  // Live preview when controls change
  Object.values(selectors).forEach(ctrl => {
    if (!ctrl) return;
    ctrl.addEventListener('input', () => {
      if (!ctx) return;
      drawAvatar(ctx, {
        hairStyle: selectors.hairStyle.value,
        hairColor: selectors.hairColor.value,
        skinColor: selectors.skinColor.value,
        eyeColor: selectors.eyeColor.value
      });
    });
  });

  // Open / close modal (preserve other buttons)
  if (openBtn) openBtn.addEventListener('click', () => modal && (modal.style.display = 'flex'));
  if (closeBtn) closeBtn.addEventListener('click', () => modal && (modal.style.display = 'none'));
  window.addEventListener('click', e => { if (e.target === modal) modal.style.display = 'none'; });

  // Save profile and notify game
  if (saveBtn) saveBtn.addEventListener('click', () => {
    if (!canvas) return;
    const dataUrl = canvas.toDataURL();
    const newProfile = {
      name: selectors.name.value,
      hairStyle: selectors.hairStyle.value,
      hairColor: selectors.hairColor.value,
      skinColor: selectors.skinColor.value,
      eyeColor: selectors.eyeColor.value,
      avatarData: dataUrl
    };
    saveProfile(newProfile);
    if (hudImg) hudImg.src = dataUrl;
    if (hudName) hudName.textContent = newProfile.name;
    window.dispatchEvent(new CustomEvent('profileChanged', {detail: newProfile}));
    if (modal) modal.style.display = 'none';
  });
});
