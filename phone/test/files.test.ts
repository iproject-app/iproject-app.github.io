const mockFile = { size: 0, base64: '' };
const mockConvert = jest.fn();
jest.mock('expo-file-system', () => ({
  Paths: { cache: 'file:///cache' },
  File: class {
    size = mockFile.size;
    base64 = async () => mockFile.base64;
  },
}));
jest.mock('expo-image-manipulator', () => ({ ImageManipulator: { manipulate: (uri: string) => mockConvert(uri) }, SaveFormat: { JPEG: 'jpeg' } }));

import { readForSending, within } from '../src/files';

const picture = { uri: 'file:///cache/one', name: 'one', isPdf: false };

beforeEach(() => {
  const image = { width: 1000, height: 1500, saveAsync: async () => ({ base64: 'converted' }) };
  mockConvert.mockReset().mockReturnValue({ renderAsync: async () => image });
});

test.each([
  ['a small JPEG', 400_000, '/9j/4AAQ', false, '/9j/4AAQ'],
  ['a small PNG', 400_000, 'iVBORw0KGgoAAA', false, 'iVBORw0KGgoAAA'],
  ['a PDF of any size', 9_000_000, 'JVBERi0', true, 'JVBERi0'],
  ['a large JPEG', 4_000_000, '/9j/4AAQ', false, 'converted'],
  ['a small HEIC', 400_000, 'AAAAJGZ0eXBoZWlj', false, 'converted'],
])('%s is sent in a form that the server reads', async (_, size, base64, isPdf, sent) => {
  Object.assign(mockFile, { size, base64 });
  expect(await readForSending({ ...picture, isPdf })).toBe(sent);
  expect(mockConvert).toHaveBeenCalledTimes(sent === 'converted' ? 1 : 0);
});

test('work that never ends fails, and work that ends in time does not', async () => {
  await expect(within(10, new Promise(() => undefined))).rejects.toThrow('too long');
  await expect(within(1000, Promise.resolve('read'))).resolves.toBe('read');
});
