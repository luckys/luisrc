import { Readable, Transform, Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const inputs = {
  complete: [[0x41], [0xe2, 0x82], [0xac]],
  truncated: [[0x41], [0xe2, 0x82]],
  invalid: [[0x41], [0xff], [0x42]],
};

export async function run(input, mode) {
  if (!Object.hasOwn(inputs, input) || !['replace', 'fatal'].includes(mode)) throw new TypeError('Caso desconocido');
  const decoder = new TextDecoder('utf-8', { fatal: mode === 'fatal' });
  const transform = new Transform({
    transform(chunk, encoding, callback) {
      try { callback(null, decoder.decode(chunk, { stream: true })); }
      catch (error) { callback(error); }
    },
    flush(callback) {
      try { callback(null, decoder.decode()); }
      catch (error) { callback(error); }
    },
  });
  let output = '';
  const sink = new Writable({ write(chunk, encoding, callback) { output += chunk.toString('utf8'); callback(); } });
  try {
    await pipeline(Readable.from(inputs[input].map(bytes => Buffer.from(bytes))), transform, sink);
    return { output, error: null };
  } catch (error) {
    return { output, error: error.name };
  }
}
