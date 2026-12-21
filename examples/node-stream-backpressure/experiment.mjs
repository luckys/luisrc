import { Writable } from 'node:stream';
import { finished } from 'node:stream/promises';
import { once } from 'node:events';

export async function experiment(respectDrain) {
  let received = 0;
  const sink = new Writable({
    highWaterMark: 16 * 1024,
    write(chunk, encoding, callback) {
      received += chunk.length;
      setImmediate(callback);
    },
  });
  const chunk = Buffer.alloc(64 * 1024);
  let peak = 0;
  let signals = 0;
  for (let i = 0; i < 40; i++) {
    const ready = sink.write(chunk);
    peak = Math.max(peak, sink.writableLength);
    if (!ready) {
      signals++;
      if (respectDrain) await once(sink, 'drain');
    }
  }
  const done = finished(sink);
  sink.end();
  await done;
  return { peak, signals, received };
}
