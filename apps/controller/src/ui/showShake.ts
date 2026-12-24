/** Zeigt die Kraft am Knopf: `--shake` steuert Wackeln und Füllstand (`styles.css`). */
export function showShake(element: HTMLElement | null, power: number) {
  if (!element) return;
  element.style.setProperty('--shake', String(power));
  element.dataset.shaking = power > 0 ? 'true' : 'false';
}
