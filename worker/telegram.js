export async function tg(env, method, body) {
  const form = body instanceof FormData;
  let data;
  try {
    const response = await fetch('https://api.telegram.org/bot' + env.BOT_TOKEN + '/' + method, {
      method: 'POST',
      body: form ? body : JSON.stringify(body),
      headers: form ? {} : { 'content-type': 'application/json' },
      signal: AbortSignal.timeout(10000),
    });
    data = await response.json();
  } catch {
    throw Object.assign(Error('Telegram yanıt vermedi.'), { uncertain: true });
  }
  if (!data.ok) {
    if (method === 'editMessageText' && data.description?.includes('message is not modified'))
      return { message_id: body.message_id };
    throw Object.assign(Error('Telegram isteği başarısız oldu.'), {
      code: data.error_code,
      retryAfter: data.parameters?.retry_after,
    });
  }
  return data.result;
}
export async function deliver(env, msg, render) {
  const common = { chat_id: env.TELEGRAM_USER_ID, parse_mode: 'HTML' };
  if (msg.chart) {
    const png = await render(msg.chart);
    const form = new FormData();
    for (const [k, v] of Object.entries({ ...common, caption: msg.caption })) form.append(k, v);
    form.append('photo', new Blob([png], { type: 'image/png' }), 'harcamalar.png');
    return tg(env, 'sendPhoto', form);
  }
  return tg(env, msg.edit ? 'editMessageText' : 'sendMessage', {
    ...common,
    text: msg.text,
    message_id: msg.edit || undefined,
    reply_markup: msg.reply_markup,
    link_preview_options: { is_disabled: true },
  });
}
export async function transcribe(env, voice) {
  if (!env.AI || voice.duration > 90 || voice.file_size > 5000000) return '';
  const info = await tg(env, 'getFile', { file_id: voice.file_id });
  const res = await fetch('https://api.telegram.org/file/bot' + env.BOT_TOKEN + '/' + info.file_path, {
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) return '';
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.length > 5000000) return '';
  let bin = '';
  for (let i = 0; i < bytes.length; i += 16384)
    bin += String.fromCharCode(...bytes.subarray(i, i + 16384));
  const result = await env.AI.run('@cf/openai/whisper-large-v3-turbo', {
    audio: btoa(bin),
    language: 'tr',
    task: 'transcribe',
    vad_filter: true,
    initial_prompt: 'Migros’ta iki yüz kırk beş lira elli kuruş harcadım. Dün ulaşım için 80 TL ödedim.',
  });
  return String(result?.text || '').trim();
}
export function privateUpdate(u, owner) {
  const obj = u?.message || u?.callback_query?.message;
  const sender = u?.callback_query?.from || u?.message?.from;
  return (
    Number.isSafeInteger(u?.update_id) &&
    obj?.chat?.type === 'private' &&
    String(sender?.id) === owner &&
    String(obj.chat.id) === owner
  );
}
