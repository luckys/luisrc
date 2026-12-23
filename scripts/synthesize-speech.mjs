import { synthesizeEdgeSpeech } from './edge-tts.mjs'

// Isolated worker: the parent can terminate a stalled WebSocket request.
try {
  const chunks = []
  for await (const chunk of process.stdin) chunks.push(chunk)
  const text = Buffer.concat(chunks).toString('utf8')
  process.stdout.write(await synthesizeEdgeSpeech(text, process.argv[2]))
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
