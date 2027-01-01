import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { fitWithin } from '../../src/lib/shrinkImage';
import { newId } from './ids';

export interface Picked {
  uri: string;
  name: string;
  isPdf: boolean;
}

export const isPdf = (name: string, type?: string | null) => type === 'application/pdf' || /\.pdf$/i.test(name);

const SMALL = 1_000_000;
/** How a PNG, a JPEG and a WebP start, in base64. */
const READABLE = /^(iVBORw0KGgo|\/9j\/|UklGR)/;

/** A PDF, and a small picture that the server can read, go as they are. Other
 *  pictures go as a JPEG of at most 2000 points, also when the phone took them
 *  as HEIC. The phone does that in the background, when it has nothing better
 *  to do, so what WhatsApp or a bank shares does not wait for it. */
export async function readForSending({ uri, isPdf: pdf }: Picked): Promise<string> {
  const file = new File(uri);
  if (pdf) return file.base64();
  if (file.size <= SMALL) {
    const asItIs = await file.base64();
    if (READABLE.test(asItIs)) return asItIs;
  }
  const first = await ImageManipulator.manipulate(uri).renderAsync();
  const size = fitWithin(first.width, first.height);
  const image = size.width === first.width ? first : await ImageManipulator.manipulate(uri).resize(size).renderAsync();
  const { base64 } = await image.saveAsync({ base64: true, compress: 0.88, format: SaveFormat.JPEG });
  if (!base64) throw new Error('The picture could not be read');
  return base64;
}

/** What another app shared is removed once it is taken over, so it is copied. */
export async function keepCopy(file: Picked): Promise<Picked> {
  const copy = new File(Paths.cache, `${newId()}${file.isPdf ? '.pdf' : ''}`);
  await new File(file.uri).copy(copy);
  return { ...file, uri: copy.uri };
}

/** Fails when it takes longer, so that one file cannot hold up the ones behind it. */
export function within<T>(ms: number, work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('It took too long')), ms);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}
