(() => {
  function logo() {
    const img = new Image();
    img.src = 'assets/ns-brand/newsphere.png';
    img.alt = 'NewsSphere';
    img.className = 'ns-masthead';
    img.width = 2172;
    img.height = 724;
    return img;
  }
  document.querySelectorAll('.em-bar .em-logo, .ef-logo, .footer-brand, .auth-aside .brand, .interest-brand').forEach(slot => {
    const img = logo();
    img.onload = () => {
      slot.replaceChildren(img);
      slot.classList.add('ns-branded');
    };
    if (img.complete && img.naturalWidth) img.onload();
  });
  document.querySelectorAll('.em-rail small:first-child, #em-sheet form').forEach(slot => {
    const icon = new Image(28,28);
    icon.src = 'assets/ns-brand/newsphere-icon.png';
    icon.alt = '';
    icon.className = 'ns-nav-mark';
    slot.prepend(icon);
    slot.classList.add('ns-nav-heading');
  });
})();
