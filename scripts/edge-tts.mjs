import { createHash, randomBytes } from 'node:crypto'
import WebSocket from 'ws'

// Microsoft required Sec-MS-GEC v2 tokens on the Edge Read Aloud endpoint
// starting in October 2026. edge-tts-universal 1.4.0 still sends v1 tokens,
// which the service rejects with HTTP 403.
const TRUSTED_CLIENT_TOKEN = '6A5AA1D4EAFF4E9FB37E23D68491D6F4'
const CHROMIUM_FULL_VERSION = '155.0.4283.45'
const CHROMIUM_MAJOR_VERSION = CHROMIUM_FULL_VERSION.split('.')[0]
const SEC_MS_GEC_VERSION = `2-${CHROMIUM_FULL_VERSION}`
const WSS_URL = `wss://api.msedgeservices.com/tts/cognitiveservices/websocket/v1?Ocp-Apim-Subscription-Key=${TRUSTED_CLIENT_TOKEN}`

const WIN_EPOCH = 11644473600
const PATENT_HASH_PREFIX = Buffer.from(
  'Copyright (C) Microsoft Corporation. All rights reserved.',
  'ascii',
)
const INCOMPATIBLE_CHARACTERS = '*/()[]{}$%^@#+=|\\~`><"&'

const u32 = (value) => value >>> 0
const rol16 = (value) => ((value << 16) | (value >>> 16)) >>> 0
const imul = Math.imul

function wordsLE4Even(data) {
  const padded = Buffer.concat([data, Buffer.alloc((4 - (data.length % 4)) % 4)])
  const words = []
  for (let offset = 0; offset < padded.length; offset += 4) {
    words.push(padded.readUInt32LE(offset))
  }
  if (words.length % 2) words.push(0)
  return words
}

function cs64WordSwap(words, keyWords) {
  const a = (keyWords[0] | 1) >>> 0
  const b = (keyWords[1] | 1) >>> 0
  let acc = 0
  let last = 0

  for (let index = 0; index < words.length; index += 2) {
    const x = words[index]
    const y = words[index + 1]

    let t = u32(u32(imul(rol16(x), 0xef0569fb)) + u32(imul(x, a)))
    t = rol16(t)
    let q = u32(imul(t, 0x76f50f34))
    q = u32(u32(imul(rol16(q), 0xc3efea97)) + q)
    acc = u32(acc + q)

    t = u32(u32(imul(rol16(y), 0xc31713db)) + u32(imul(y, b)))
    t = rol16(t)
    q = u32(imul(t, 0x1881ce3c))
    last = u32(u32(imul(rol16(q), 0x35bd1ec9)) + q)
    acc = u32(acc + last)
  }

  return [last, acc]
}

function cs64Reversible(words, keyWords) {
  const a = (keyWords[0] | 1) >>> 0
  const b = (keyWords[1] | 1) >>> 0
  let state = 0
  let acc = 0

  for (let index = 0; index < words.length; index += 2) {
    const x = words[index]
    const y = words[index + 1]

    state = u32(imul(u32(state + x), a))
    for (const constant of [0xcf98b111, 0x87085b9f, 0x12ceb96d, 0x257e1d83]) {
      state = u32(imul(rol16(state), constant))
    }

    let t = u32(imul(u32(y + state), b))
    t = u32(imul(rol16(t), 0xa27416f5))
    t = u32(imul(rol16(t), 0xd38396ff))
    t = rol16(t)

    acc = u32(acc + state)
    state = u32(imul(rol16(u32(imul(t, 0x7c932b89))), 0xbfa49f69))
    acc = u32(acc + state)
  }

  return [state, acc]
}

function patentHash(data) {
  const digest = createHash('sha256').update(data).digest()
  const dataWords = wordsLE4Even(data)
  const digestWords = wordsLE4Even(digest)
  const swapped = cs64WordSwap(dataWords, digestWords)
  const reversed = cs64Reversible(dataWords, digestWords)
  const cs64 = Buffer.alloc(8)
  cs64.writeUInt32LE(u32(swapped[0] ^ reversed[0]), 0)
  cs64.writeUInt32LE(u32(swapped[1] ^ reversed[1]), 4)
  return [cs64.toString('hex').toUpperCase(), digest.toString('hex').toUpperCase()]
}

export function generateSecMsGecV2(unixTimestamp = Date.now() / 1000) {
  let ticks = unixTimestamp + WIN_EPOCH
  ticks -= ticks % 300
  ticks *= 1e9 / 100
  const strToHash = `${ticks.toFixed(0)}${TRUSTED_CLIENT_TOKEN}`
  const data = Buffer.concat([PATENT_HASH_PREFIX, Buffer.from(strToHash, 'ascii')])
  const [cs64, sha256] = patentHash(data)
  return `${cs64}-${sha256}`
}

export function toFullVoiceName(voice) {
  if (voice.startsWith('Microsoft Server Speech Text to Speech Voice (')) {
    return voice
  }
  const match = /^([a-z]{2,})-([A-Z]{2,})-(.+Neural)$/.exec(voice)
  if (!match) throw new Error(`Invalid voice name: ${voice}`)
  const [, language, region, rest] = match
  const parts = rest.split('-')
  const name = parts.pop()
  const fullRegion = [region, ...parts].join('-')
  return `Microsoft Server Speech Text to Speech Voice (${language}-${fullRegion}, ${name})`
}

function removeIncompatibleCharacters(text) {
  let clean = text
  for (const character of INCOMPATIBLE_CHARACTERS) {
    clean = clean.split(character).join('')
  }
  return clean
}

function escapeXml(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

export function buildSsml(text, voice) {
  const processed = escapeXml(removeIncompatibleCharacters(text))
  return `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='en-US'><voice name='${toFullVoiceName(voice)}'><prosody pitch='+0Hz' rate='+0%' volume='+0%'>${processed}</prosody></voice></speak>`
}

function dateToString(date = new Date()) {
  return date.toISOString().replace(/[-:.]/g, '').slice(0, -1)
}

function parseHeaders(text) {
  const headers = {}
  for (const line of text.split('\r\n')) {
    const colon = line.indexOf(':')
    if (colon > 0) {
      headers[line.slice(0, colon).trim()] = line.slice(colon + 1).trim()
    }
  }
  return headers
}

function splitTextByByteLength(text, byteLength = 4096) {
  const encoder = new TextEncoder()
  const words = text.split(/(\s+)/)
  const chunks = []
  let current = ''

  for (const word of words) {
    const candidate = current + word
    if (encoder.encode(candidate).length <= byteLength) {
      current = candidate
    } else if (current) {
      chunks.push(current.trim())
      current = word
    } else {
      const bytes = encoder.encode(word)
      for (let offset = 0; offset < bytes.length; offset += byteLength) {
        chunks.push(new TextDecoder().decode(bytes.slice(offset, offset + byteLength)))
      }
    }
  }
  if (current.trim()) chunks.push(current.trim())
  return chunks.filter(Boolean)
}

function synthesizeChunk(text, voice) {
  const connectionId = randomBytes(16).toString('hex')
  const url = `${WSS_URL}&Sec-MS-GEC=${generateSecMsGecV2()}&Sec-MS-GEC-Version=${SEC_MS_GEC_VERSION}&ConnectionId=${connectionId}`
  const websocket = new WebSocket(url, {
    headers: {
      'User-Agent': `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROMIUM_MAJOR_VERSION}.0.0.0 Safari/537.36 Edg/${CHROMIUM_MAJOR_VERSION}.0.0.0`,
      'Accept-Encoding': 'gzip, deflate, br, zstd',
      'Accept-Language': 'en-US,en;q=0.9',
      Pragma: 'no-cache',
      'Cache-Control': 'no-cache',
      Origin: 'chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold',
      Cookie: `muid=${randomBytes(16).toString('hex').toUpperCase()};`,
    },
  })

  return new Promise((resolve, reject) => {
    const audio = []
    let settled = false
    const timer = setTimeout(() => {
      finish(new Error('Edge TTS synthesis timed out'))
    }, 90_000)

    function finish(error) {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (error) {
        websocket.terminate()
        reject(error)
      } else {
        resolve(Buffer.concat(audio))
      }
    }

    websocket.on('unexpected-response', (_request, response) => {
      response.resume()
      const error = new Error(
        `Edge TTS handshake failed with HTTP ${response.statusCode}`,
      )
      error.statusCode = response.statusCode
      finish(error)
    })

    websocket.on('open', () => {
      const timestamp = dateToString()
      const requestId = randomBytes(16).toString('hex')
      websocket.send(
        `X-Timestamp:${timestamp}\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n${JSON.stringify(
          {
            context: {
              synthesis: {
                audio: {
                  metadataoptions: {
                    sentenceBoundaryEnabled: false,
                    wordBoundaryEnabled: true,
                  },
                  outputFormat: 'audio-24khz-48kbitrate-mono-mp3',
                },
              },
            },
          },
        )}`,
      )
      websocket.send(
        `X-RequestId:${requestId}\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:${timestamp}Z\r\nPath:ssml\r\n\r\n${buildSsml(text, voice)}`,
      )
    })

    websocket.on('message', (data, isBinary) => {
      const buffer = Buffer.from(data)
      if (!isBinary) {
        const message = buffer.toString('utf8')
        const headerEnd = message.indexOf('\r\n\r\n')
        const headers = parseHeaders(
          headerEnd >= 0 ? message.slice(0, headerEnd) : message,
        )
        if (headers.Path === 'turn.end') {
          if (audio.length === 0) {
            finish(new Error('Edge TTS returned empty audio'))
          } else {
            websocket.close(1000)
            finish()
          }
        }
        return
      }

      if (buffer.length < 2) return
      const headerLength = buffer.readUInt16BE(0)
      if (headerLength + 2 > buffer.length) return
      const headers = parseHeaders(buffer.subarray(2, 2 + headerLength).toString('utf8'))
      if (headers.Path === 'audio') {
        audio.push(buffer.subarray(2 + headerLength))
      }
    })

    websocket.on('error', (error) => {
      finish(new Error(`Edge TTS WebSocket error: ${error.message}`))
    })

    websocket.on('close', (code, reason) => {
      if (!settled) {
        const detail = reason?.length ? `: ${reason.toString()}` : ''
        finish(
          new Error(
            `Edge TTS connection closed before synthesis completed (code ${code}${detail})`,
          ),
        )
      }
    })
  })
}

export async function synthesizeEdgeSpeech(text, voice) {
  if (typeof text !== 'string' || !text.trim()) {
    throw new Error('Text must not be empty')
  }
  if (!voice) throw new Error('Voice is required')

  const chunks = splitTextByByteLength(removeIncompatibleCharacters(text))
  const audio = []
  for (const chunk of chunks) {
    audio.push(await synthesizeChunk(chunk, voice))
  }
  if (audio.length === 0) throw new Error('No text to synthesize')
  return Buffer.concat(audio)
}
