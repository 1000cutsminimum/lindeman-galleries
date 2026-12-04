(() => {
  function init() {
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
  showSelected();

  const viewer = document.querySelector('.art-viewer');
  if (!viewer || typeof viewer.showModal !== 'function') return;
  const largeImage = viewer.querySelector('.art-viewer-image');
  const title = viewer.querySelector('#art-viewer-title');
  let opener;
  gallery.addEventListener('click', event => {
    const link = event.target.closest('.work-enlarge');
    if (!link || event.defaultPrevented || event.button !== 0 || event.ctrlKey ||
        event.metaKey || event.shiftKey || event.altKey) return;
    const figure = link.closest('figure');
    const caption = figure.querySelector('.work-details dd');
    event.preventDefault();
    opener = link;
    title.textContent = caption.textContent.trim();
    largeImage.alt = link.querySelector('img').alt;
    largeImage.src = link.href;
    viewer.showModal();
  });
  viewer.addEventListener('close', () => {
    largeImage.removeAttribute('src');
    if (opener?.isConnected) opener.focus({preventScroll: true});
    opener = null;
  });
  }
  document.addEventListener('gallery:page', init);
  init();
})();
