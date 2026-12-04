(() => {
  const gallery = document.querySelector('.collage');
  if (!gallery) return;
  const radios = [...gallery.querySelectorAll('.work-list input[type="radio"]')];
  const figures = [...gallery.querySelectorAll('.work-preview > figure')];
  function showSelected() {
    const selected = radios.find(radio => radio.checked)?.getAttribute('aria-controls');
    if (!selected || !figures.some(figure => figure.id === selected)) return;
    for (const figure of figures) figure.classList.toggle('is-current', figure.id === selected);
    gallery.classList.add('is-interactive');
  }
  gallery.addEventListener('change', showSelected);
  window.addEventListener('pageshow', showSelected);
  showSelected();
})();
