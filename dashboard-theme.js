(() => {
 const key = 'ch360-dashboard-theme';
 const root = document.documentElement;
 let theme = 'dark';
 try {
  if (localStorage.getItem(key) === 'light') theme = 'light';
 } catch {
  // The selector still works when storage is disabled.
 }
 root.dataset.theme = theme;
 document.addEventListener('DOMContentLoaded', () => {
  const picker = document.getElementById('themePicker');
  picker.value = theme;
  picker.addEventListener('change', () => {
   root.dataset.theme = picker.value;
   try {
    localStorage.setItem(key, picker.value);
   } catch {
    // Keep the selected theme for this page.
   }
  });
 });
})();
