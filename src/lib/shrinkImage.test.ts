import { afterEach, describe, expect, it, vi } from 'vitest';
import { fitWithin, shrinkImage } from './shrinkImage';

const fileOf = (type: string, size: number) =>
  new File([new Uint8Array(size)], 'photo', { type });

afterEach(() => vi.unstubAllGlobals());

describe('shrinkImage', () => {
  it('fits the long side and never enlarges', () => {
    expect(fitWithin(4000, 3000)).toEqual({ width: 2000, height: 1500 });
    expect(fitWithin(1000, 4000)).toEqual({ width: 500, height: 2000 });
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  });

  it('sends a PDF and a small photo as they are', async () => {
    const pdf = fileOf('application/pdf', 3_000_000);
    const small = fileOf('image/jpeg', 1000);
    expect(await shrinkImage(pdf)).toBe(pdf);
    expect(await shrinkImage(small)).toBe(small);
  });

  it('sends a photo the browser cannot decode as it is', async () => {
    vi.stubGlobal('createImageBitmap', async () => {
      throw new Error('cannot decode');
    });
    const heic = fileOf('image/heic', 1000);
    expect(await shrinkImage(heic)).toBe(heic);
  });
});
