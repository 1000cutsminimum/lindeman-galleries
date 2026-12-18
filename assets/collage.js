(() => {
  const mounted = new WeakSet();
  function init() {
    const gallery = document.querySelector('.collage');
    const sculpture = document.querySelector('.sculpture-enlarge')?.closest('main');
    const root = gallery || sculpture;
    if (!root || mounted.has(root)) return;
    mounted.add(root);
    if (gallery) {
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
      mountViewer(gallery, '.work-enlarge', (link, image) =>
        link.closest('figure')?.querySelector('.work-details dd')?.textContent.trim() || image.alt);
    } else {
      mountViewer(sculpture, '.sculpture-enlarge', link =>
        link.closest('.case-study')?.querySelector('h3')?.textContent.trim() || 'Sculpture');
    }
  }

  function mountViewer(root, selector, imageTitle) {
    const viewer = document.querySelector('.art-viewer');
    if (!viewer || typeof viewer.showModal !== 'function') return;
    const largeImage = viewer.querySelector('.art-viewer-image');
    const title = viewer.querySelector('#art-viewer-title');
    let opener;
    root.addEventListener('click', event => {
      const link = event.target.closest(selector);
      if (!link || event.defaultPrevented || event.button !== 0 || event.ctrlKey ||
          event.metaKey || event.shiftKey || event.altKey) return;
      const image = link.querySelector('img');
      if (!image) return;
      event.preventDefault();
      opener = link;
      title.textContent = imageTitle(link, image);
      largeImage.alt = image.alt;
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
