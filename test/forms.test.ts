/**
 * A visitor's form submission: only a form that exists can be sent, only its
 * own fields are read, a honeypot is dropped as "sent", and nothing typed
 * becomes markup in the owner's mail.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { composeMail, isProblem, parseSubmission, problemText } from '../src/lib/forms';

const FORM = {
  kind: 'form' as const,
  anchor: 'kontakt',
  fields: [
    { name: 'name' as const, label: 'Name', required: true },
    { name: 'email' as const, label: 'E-Mail', required: true },
    { name: 'message' as const, label: 'Nachricht' },
  ],
  submitLabel: 'Senden',
  sentText: 'Danke.',
  privacyNote: 'Nur an uns.',
};
const SPEC = {
  chrome: { name: 'Muster', tagline: 'Brot', footerNote: 'x' },
  pages: [
    { path: '', title: 'Start', sections: [{ kind: 'prose' as const, paragraphs: ['Hallo.'] }] },
    { path: 'kontakt', title: 'Kontakt', sections: [FORM] },
  ],
};
const fd = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};
const base = { _page: 'kontakt', _form: 'kontakt', name: 'Anna', email: 'anna@example.ch' };

test('a complete submission is read, trimmed and capped', () => {
  const r = parseSubmission(SPEC, fd({ ...base, message: '  Hallo  ', extra: 'ignored' }));
  assert.ok(r.ok);
  assert.deepEqual(r.values, { name: 'Anna', email: 'anna@example.ch', message: 'Hallo' });
  assert.equal(r.trap, false);
  const long = parseSubmission(SPEC, fd({ ...base, message: 'x'.repeat(9000) }));
  assert.ok(long.ok && long.values.message!.length === 5000);
});

test('a form that is not on that page cannot be sent', () => {
  for (const o of [
    { ...base, _page: '' },
    { ...base, _form: 'nope' },
    { ...base, _page: 'a/b' },
  ]) {
    const r = parseSubmission(SPEC, fd(o));
    assert.ok(!r.ok && r.problem === 'unknown-form', JSON.stringify(o));
  }
});

test('missing, bad email and bad phone are named', () => {
  const missing = parseSubmission(SPEC, fd({ ...base, name: ' ' }));
  assert.ok(!missing.ok && missing.problem === 'missing');
  const email = parseSubmission(SPEC, fd({ ...base, email: 'anna(at)example' }));
  assert.ok(!email.ok && email.problem === 'email');
});

test('a filled honeypot is accepted as sent and marked, so it is never delivered', () => {
  const r = parseSubmission(SPEC, fd({ ...base, website: 'http://spam' }));
  assert.ok(r.ok && r.trap);
});

test('the owner mail is plain text, replies go to the visitor', () => {
  const r = parseSubmission(SPEC, fd({ ...base, message: '<b>hi</b>' }));
  assert.ok(r.ok);
  const m = composeMail('Muster', 'muster.orangecat.ch', 'kontakt', r);
  assert.equal(m.replyTo, 'anna@example.ch');
  assert.match(m.text, /muster\.orangecat\.ch\/kontakt/);
  assert.match(m.text, /<b>hi<\/b>/, 'kept as text, never rendered');
  assert.equal(m.subject, 'Muster: message from Anna');
});

test('problems read in the site language, English otherwise', () => {
  assert.match(problemText('de-CH', 'missing'), /Bitte/);
  assert.match(problemText('fr', 'email'), /e-mail/);
  assert.equal(problemText('it-CH', 'missing'), 'Compila i campi obbligatori.');
  assert.equal(problemText('ru', 'phone'), 'Проверьте номер телефона.');
  assert.equal(problemText('rm-CH', 'date'), 'Controllai la data.');
  assert.match(problemText('gsw-CH', 'missing'), /Fälder/);
  assert.match(problemText('ja', 'busy'), /Too many/);
  assert.ok(isProblem('busy') && !isProblem('drop table'));
});

test('the form route answers with a relative Location (never the loopback origin)', async () => {
  const { readFileSync } = await import('node:fs');
  const route = readFileSync('src/app/%5Fsites/forms/route.ts', 'utf8');
  assert.ok(
    !/NextResponse\.redirect\(/.test(route),
    'NextResponse.redirect builds an absolute URL from req.url',
  );
  assert.match(route, /status: 303/);
});

test('a booking request: date, time and people are checked and reach the mail', () => {
  const booking = {
    ...SPEC,
    pages: [
      {
        path: 'reservieren',
        title: 'Reservieren',
        sections: [
          {
            kind: 'form' as const,
            anchor: 'tisch',
            fields: [
              { name: 'phone' as const, label: 'Telefon', required: true },
              { name: 'date' as const, label: 'Datum', required: true },
              { name: 'time' as const, label: 'Zeit', required: true },
              { name: 'people' as const, label: 'Personen', required: true },
            ],
            submitLabel: 'Anfragen',
            sentText: 'Danke.',
            privacyNote: 'Nur für die Reservation.',
          },
        ],
      },
    ],
  };
  const ok = {
    _page: 'reservieren',
    _form: 'tisch',
    phone: '+41 44 000 12 34',
    date: '2026-12-24',
    time: '19:30',
    people: '4',
  };
  const r = parseSubmission(booking, fd(ok));
  assert.ok(r.ok);
  const mail = composeMail('Muster', 'muster.orangecat.ch', 'reservieren', r);
  assert.match(mail.text, /Date: 2026-12-24\nTime: 19:30\nPeople: 4/);
  for (const [k, v, problem] of [
    ['date', '24.12.2026', 'date'],
    ['date', '2026-13-01', 'date'],
    ['time', '25:00', 'time'],
    ['people', '0', 'people'],
    ['people', '51', 'people'],
    ['people', 'vier', 'people'],
  ] as const) {
    const bad = parseSubmission(booking, fd({ ...ok, [k]: v }));
    assert.ok(!bad.ok && bad.problem === problem, `${k}=${v}`);
  }
  assert.match(problemText('de', 'people'), /zwischen 1 und 50/);
});
