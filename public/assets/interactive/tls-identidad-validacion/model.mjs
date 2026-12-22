export function cases(data) {
  const tls = data.tls;
  if (typeof tls?.untrusted !== 'string' || typeof tls?.wrong_name !== 'string' || typeof tls?.trusted?.authorized !== 'boolean') throw new TypeError('Captura inválida');
  return [
    { trust: 'sin confianza adicional', name: 'localhost', outcome: tls.untrusted },
    { trust: 'certificado local confiable', name: 'wrong.test', outcome: tls.wrong_name },
    { trust: 'certificado local confiable', name: 'localhost', outcome: tls.trusted.authorized ? 'autorizada' : 'no autorizada' },
  ];
}
