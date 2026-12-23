// Herkese açık kestirme yalnızca boş bir kurulum sorusu içerir.
import { readFileSync, mkdirSync, writeFileSync, copyFileSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const uid = () => randomUUID().toUpperCase();
const text = (prefix = '', source, name) => ({
  WFSerializationType: 'WFTextTokenString',
  Value: {
    string: prefix + (source ? '\ufffc' : ''),
    attachmentsByRange: source
      ? {
          ['{' + prefix.length + ', 1}']: { Type: 'ActionOutput', OutputName: name, OutputUUID: source },
        }
      : {},
  },
});
const item = (key, value) => ({ WFItemType: 0, WFKey: text(key), WFValue: value });
const dict = (...items) => ({
  WFSerializationType: 'WFDictionaryFieldValue',
  Value: { WFDictionaryFieldValueItems: items },
});
const action = (id, params) => ({
  WFWorkflowActionIdentifier: 'is.workflow.actions.' + id,
  WFWorkflowActionParameters: params,
});
export function workflow(origin) {
  const code = uid(),
    phrase = uid(),
    result = uid();
  assert.equal(new URL(origin).protocol, 'https:');
  assert.equal(new URL(origin).origin, origin);
  return {
    WFWorkflowName: 'Harcama Ekle',
    WFWorkflowClientVersion: '4042.0.2.2',
    WFWorkflowMinimumClientVersion: 900,
    WFWorkflowMinimumClientVersionString: '900',
    WFWorkflowIcon: { WFWorkflowIconGlyphNumber: 59511, WFWorkflowIconStartColor: 0x16b981ff },
    WFWorkflowTypes: ['NCWidget', 'WatchKit'],
    WFQuickActionSurfaces: [],
    WFWorkflowHasOutputFallback: false,
    WFWorkflowHasShortcutInputVariables: false,
    WFWorkflowInputContentItemClasses: ['WFStringContentItem'],
    WFWorkflowOutputContentItemClasses: [],
    WFWorkflowImportQuestions: [
      {
        ActionIndex: 0,
        Category: 'Parameter',
        DefaultValue: '',
        ParameterKey: 'WFTextActionText',
        Text: 'Cep Payı’nda Ayarlar bölümünden kopyaladığın Siri kodunu buraya yapıştır.',
      },
    ],
    WFWorkflowActions: [
      action('gettext', { UUID: code, WFTextActionText: 'KOD' }),
      action('dictatetext', {
        UUID: phrase,
        WFDictateTextStopListening: 'After Pause',
        WFSpeechLanguage: 'tr-TR',
      }),
      action('downloadurl', {
        UUID: result,
        WFURL: origin + '/api/quick',
        WFHTTPMethod: 'POST',
        ShowHeaders: true,
        WFHTTPHeaders: dict(item('Authorization', text('Bearer ', code, 'Text'))),
        WFHTTPBodyType: 'JSON',
        WFJSONValues: dict(item('text', text('', phrase, 'Dictated Text'))),
      }),
      action('notification', {
        WFNotificationActionTitle: 'Cep Payı',
        WFNotificationActionSound: false,
        WFNotificationActionBody: text('', result, 'Contents of URL'),
      }),
    ],
  };
}
if (fileURLToPath(import.meta.url) === process.argv[1]) {
  const origin = JSON.parse(readFileSync('wrangler.jsonc', 'utf8')).vars.APP_ORIGIN;
  mkdirSync('.wrangler', { recursive: true });
  const dir = mkdtempSync('.wrangler/siri-');
  const plist = join(dir, 'unsigned.shortcut'),
    file = join(dir, 'Harcama Ekle.shortcut');
  writeFileSync(plist, JSON.stringify(workflow(origin)));
  execFileSync('plutil', ['-convert', 'binary1', plist]);
  execFileSync('shortcuts', ['sign', '--mode', 'anyone', '--input', plist, '--output', file], {
    stdio: 'inherit',
  });
  assert.equal(readFileSync(file).subarray(0, 4).toString(), 'AEA1');
  copyFileSync(file, 'web/harcama-ekle.shortcut');
  console.log('Harcama Ekle kestirmesi imzalandı.');
}
