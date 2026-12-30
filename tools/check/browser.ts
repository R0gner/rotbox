/** What the picture needs of a browser when nobody draws it. Import it first: some files look for the language as soon as they are loaded. */
export const SCREEN = { width: 1920, height: 1080 };

const gradient = { addColorStop() {} };
/** Takes everything and draws nothing */
const pen = new Proxy({}, {
  get: (_, what) => {
    switch (what) {
      case 'createImageData': case 'getImageData': return (...size: number[]) => ({ data: new Uint8ClampedArray(size.at(-1)! * size.at(-2)! * 4) });
      case 'createRadialGradient': case 'createLinearGradient': return () => gradient;
      case 'measureText': return () => ({ width: 0 });
      default: return () => {};
    }
  },
  set: () => true,
});
const canvas = () => ({ width: 0, height: 0, style: {}, getContext: () => pen });

Object.assign(globalThis, {
  window: { innerWidth: SCREEN.width, innerHeight: SCREEN.height, devicePixelRatio: 1 },
  document: { createElement: canvas },
  location: { search: '?lang=en' },
  localStorage: { getItem: () => null, setItem() {} },
});
