import '@testing-library/jest-dom/vitest';

// jsdom doesn't implement real media playback — HTMLMediaElement.play()
// returns undefined instead of a Promise (real browsers always return one
// per spec), which breaks any code calling .catch() on it, as
// ResultPanel.tsx does. Stub both so tests can exercise that code path.
if (typeof HTMLMediaElement !== 'undefined') {
  HTMLMediaElement.prototype.play = () => Promise.resolve();
  HTMLMediaElement.prototype.pause = () => {};
}
