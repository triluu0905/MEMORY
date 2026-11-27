if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const seam = document.querySelector<SVGSVGElement>('.seam');
  seam?.pauseAnimations?.();
}
