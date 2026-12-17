import '@testing-library/jest-dom/vitest';

// jsdom не умеет canvas — заглушка для компонентов, которые её касаются.
if (!HTMLCanvasElement.prototype.getContext) {
  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    value: () => null,
    writable: true
  });
}
