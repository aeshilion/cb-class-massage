// The loop has no sound and needs no tap. Who asked for less motion sees the still picture.
const film = document.querySelector('video');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const show = () => (calm.matches ? film.pause() : film.play().catch(() => {}));
calm.addEventListener('change', show);
show();
