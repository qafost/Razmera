/* الشريط السفلي بيختفي وإنت نازل ويرجع وإنت طالع — عشان م يغطيش المحتوى */
(function () {
  var nav = document.querySelector('.bottomnav');
  if (!nav) return;
  var last = window.scrollY || 0, ticking = false;
  function apply() {
    var y = window.scrollY || 0;
    var goingDown = y > last + 4;
    var goingUp = y < last - 4;
    if (goingDown && y > 160) nav.classList.add('is-hidden');
    else if (goingUp || y <= 160) nav.classList.remove('is-hidden');
    last = y;
    ticking = false;
  }
  window.addEventListener('scroll', function () {
    if (!ticking) { ticking = true; requestAnimationFrame(apply); }
  }, { passive: true });
})();
