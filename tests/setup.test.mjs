import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyOwner } from '../scripts/telegram-setup.mjs';

test('Başka uygulamada kullanılan botu devralmaz', async () => {
  const api = async (method) =>
    method === 'getMe' ? { username: 'CepDenemeBot', is_bot: true } : { url: 'https://ornek.test/bot' };
  await assert.rejects(
    verifyOwner({ api, show: () => assert.fail('Bağlantı sunulmamalı.') }),
    /etkin bir bağlantısı/,
  );
});
test('Eşleştirme yalnız doğru kodun özel sohbet sahibini kabul eder', async () => {
  let challenge = '';
  const api = async (method) => {
    if (method === 'getMe') return { username: 'CepDenemeBot', is_bot: true };
    if (method === 'getWebhookInfo') return { url: '' };
    assert.equal(method, 'getUpdates');
    const update = (id, from, type = 'private', text = challenge) => ({
      message: { chat: { id, type }, from: { id: from, is_bot: false }, text: '/start ' + text },
    });
    return [update(1, 1, 'group'), update(5, 9), update(6, 6, 'private', 'eski'), update(87, 87)];
  };
  const user = await verifyOwner({
    api,
    show: (url) => {
      challenge = new URL(url).searchParams.get('start');
    },
    attempts: 1,
  });
  assert.ok(challenge.startsWith('cep_'));
  assert.equal(user, '87');
});
