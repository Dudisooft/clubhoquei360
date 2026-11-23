(() => {
 const key = 'ch360-dashboard-theme';
 const root = document.documentElement;
 let theme = 'dark';
 try {
  if (localStorage.getItem(key) === 'light') theme = 'light';
 } catch {}
 function setTheme(value) {
  theme = value;
  root.dataset.theme = value;
  try { localStorage.setItem(key, value); } catch {}
 }
 root.dataset.theme = theme;
 document.addEventListener('DOMContentLoaded', () => {
  const picker = document.getElementById('themePicker');
  if (picker) {
   picker.value = theme;
   picker.addEventListener('change', () => setTheme(picker.value));
  }
  const toggle = document.getElementById('theme');
  if (toggle) toggle.addEventListener('click', () => setTheme(theme === 'dark' ? 'light' : 'dark'));
 });
})();
