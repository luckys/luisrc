import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildSsml, generateSecMsGecV2, toFullVoiceName } from '../scripts/edge-tts.mjs'

test('generates a Sec-MS-GEC v2 token matching a captured Edge token', () => {
  assert.equal(
    generateSecMsGecV2(1791888000),
    '492D7694A183A45E-56E821F95D4579C5B7C7E33DC7303FF379EC36D510213555BBBB9EB17EF15876',
  )
})

test('builds SSML for short voice names and escaped narration', () => {
  assert.equal(
    toFullVoiceName('es-ES-AlvaroNeural'),
    'Microsoft Server Speech Text to Speech Voice (es-ES, AlvaroNeural)',
  )
  assert.equal(
    toFullVoiceName('en-US-AndrewMultilingualNeural'),
    'Microsoft Server Speech Text to Speech Voice (en-US, AndrewMultilingualNeural)',
  )
  const ssml = buildSsml("It's fine & <ok>", 'en-US-AndrewNeural')
  assert.match(
    ssml,
    /<voice name='Microsoft Server Speech Text to Speech Voice \(en-US, AndrewNeural\)'>/,
  )
  assert.match(ssml, />It&apos;s fine  ok<\/prosody>/)
})
