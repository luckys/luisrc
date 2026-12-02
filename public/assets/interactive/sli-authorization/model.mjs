// Expected access and payload validity are fixture oracles, not production authorization checks.
export function classify({ expectedAccess, status, bodyValid }) {
  if (!['allow', 'deny'].includes(expectedAccess) || ![200, 403, null].includes(status) || typeof bodyValid !== 'boolean') {
    throw new TypeError('invalid fixture observation')
  }
  const expectedStatus = expectedAccess === 'allow' ? 200 : 403
  return { good: status === expectedStatus && bodyValid,
    unexpectedGrant: expectedAccess === 'deny' && status === 200 }
}

export function summarize(events) {
  if (events.length === 0) return { eligible: 0, good: 0, ratio: null, unexpectedGrants: 0 }
  const results = events.map(classify)
  const good = results.filter(result => result.good).length
  return { eligible: results.length, good, ratio: good / results.length,
    unexpectedGrants: results.filter(result => result.unexpectedGrant).length }
}
