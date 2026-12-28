// Fullscreen, from Alt+Enter anywhere or from the menu. In fullscreen the page may also keep keys the browser normally takes,
// so Ctrl+W crouches and walks instead of closing the tab, and Esc opens the menu instead of leaving fullscreen.
export const isFull = () => !!document.fullscreenElement;
export async function toggleFull() {
  try {
    if (isFull()) { navigator.keyboard?.unlock?.(); await document.exitFullscreen(); return true; }
    await document.documentElement.requestFullscreen();
    await navigator.keyboard?.lock?.(['Escape', 'KeyW', 'KeyT', 'KeyN']).catch(() => {});
    return true;
  } catch { return false; }                                            // an embedded frame may not be allowed to
}
export function fullscreenKey() {
  addEventListener('keydown', (e) => {
    if (!e.altKey || (e.code !== 'Enter' && e.code !== 'NumpadEnter')) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (!e.repeat) toggleFull();
  }, true);
}
