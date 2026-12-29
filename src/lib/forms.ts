/**
 * What happens when a visitor sends a site's form (sitekit `form` section).
 * Pure apart from `deliver`: shared, file for file, by the engine and by a
 * site's export, so a form behaves the same wherever the site runs.
 *
 * The rules: only a form that exists on the named page can be sent; only its
 * own fields are read; a filled honeypot is answered as "sent" and dropped
 * (a bot learns nothing); every value is length-capped and the mail is plain
 * text, so nothing a visitor types becomes markup in the owner's inbox.
 */
import { sendMail, conventionalFrom } from '@bitbaum/mail-kit';
import { sitePageAt, type SiteFormField, type SiteSettings, type SiteSpec } from '@bitbaum/sitekit';

export type FormProblem =
  | 'unknown-form'
  | 'missing'
  | 'email'
  | 'phone'
  | 'date'
  | 'time'
  | 'people'
  | 'not-configured'
  | 'failed'
  | 'busy';

export type ParsedSubmission =
  | {
      ok: true;
      page: string;
      anchor: string;
      values: Partial<Record<SiteFormField['name'], string>>;
      trap: boolean;
    }
  | { ok: false; page: string; anchor: string; problem: FormProblem };

const LIMITS: Record<SiteFormField['name'], number> = {
  name: 200,
  email: 254,
  phone: 40,
  message: 5000,
  date: 10,
  time: 5,
  people: 2,
};
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^[+()\d\s./-]{6,40}$/;
const DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const PEOPLE = /^([1-9]|[1-4]\d|50)$/;

const str = (v: FormDataEntryValue | null) => (typeof v === 'string' ? v : '');

export function parseSubmission(spec: SiteSpec, form: FormData): ParsedSubmission {
  const page = str(form.get('_page')).slice(0, 64);
  const anchor = str(form.get('_form')).slice(0, 64);
  const section = sitePageAt(spec.pages, page)?.sections.find(
    (s) => s.kind === 'form' && s.anchor === anchor,
  );
  if (!section || section.kind !== 'form')
    return { ok: false, page, anchor, problem: 'unknown-form' };

  const values: Partial<Record<SiteFormField['name'], string>> = {};
  for (const field of section.fields) {
    const v = str(form.get(field.name)).trim().slice(0, LIMITS[field.name]);
    if (!v) {
      if (field.required) return { ok: false, page, anchor, problem: 'missing' };
      continue;
    }
    if (field.name === 'email' && !EMAIL.test(v))
      return { ok: false, page, anchor, problem: 'email' };
    if (field.name === 'phone' && !PHONE.test(v))
      return { ok: false, page, anchor, problem: 'phone' };
    if (field.name === 'date' && !DATE.test(v)) return { ok: false, page, anchor, problem: 'date' };
    if (field.name === 'time' && !TIME.test(v)) return { ok: false, page, anchor, problem: 'time' };
    if (field.name === 'people' && !PEOPLE.test(v))
      return { ok: false, page, anchor, problem: 'people' };
    values[field.name] = v;
  }
  if (!values.email && !values.phone) return { ok: false, page, anchor, problem: 'missing' };
  return { ok: true, page, anchor, values, trap: str(form.get('website')).trim() !== '' };
}

/** The owner's mail: plain text, reply goes to the visitor. */
export function composeMail(
  siteName: string,
  host: string,
  page: string,
  values: ParsedSubmission & { ok: true },
) {
  const v = values.values;
  const lines = [
    `A message from your website ${host}${page ? `/${page}` : ''}:`,
    '',
    ...(v.name ? [`Name: ${v.name}`] : []),
    ...(v.email ? [`Email: ${v.email}`] : []),
    ...(v.phone ? [`Phone: ${v.phone}`] : []),
    ...(v.date ? [`Date: ${v.date}`] : []),
    ...(v.time ? [`Time: ${v.time}`] : []),
    ...(v.people ? [`People: ${v.people}`] : []),
    ...(v.message ? ['', v.message] : []),
  ];
  return {
    subject: `${siteName}: message from ${v.name ?? v.email ?? v.phone}`.slice(0, 200),
    text: lines.join('\n'),
    replyTo: v.email,
  };
}

export async function deliver(
  settings: SiteSettings,
  siteName: string,
  mail: ReturnType<typeof composeMail>,
): Promise<'sent' | FormProblem> {
  if (!settings.formTo) return 'not-configured';
  const r = await sendMail({
    to: settings.formTo,
    from: conventionalFrom(siteName),
    subject: mail.subject,
    text: mail.text,
    replyTo: mail.replyTo,
  });
  return r.sent ? 'sent' : 'failed';
}

/** What the visitor reads when a form could not be sent, in the site's language. */
type FormLocale = 'de' | 'en' | 'fr' | 'gsw' | 'it' | 'rm' | 'ru';

const MESSAGES: Record<FormLocale, Record<FormProblem, string>> = {
  de: {
    'unknown-form': 'Dieses Formular gibt es nicht mehr. Bitte laden Sie die Seite neu.',
    missing: 'Bitte füllen Sie die markierten Felder aus.',
    email: 'Bitte prüfen Sie die E-Mail-Adresse.',
    phone: 'Bitte prüfen Sie die Telefonnummer.',
    date: 'Bitte prüfen Sie das Datum.',
    time: 'Bitte prüfen Sie die Uhrzeit.',
    people: 'Bitte geben Sie eine Personenzahl zwischen 1 und 50 an.',
    'not-configured': 'Diese Website kann noch keine Nachrichten empfangen.',
    failed:
      'Die Nachricht konnte nicht gesendet werden. Bitte versuchen Sie es später noch einmal.',
    busy: 'Zu viele Nachrichten in kurzer Zeit. Bitte versuchen Sie es in ein paar Minuten noch einmal.',
  },
  fr: {
    'unknown-form': 'Ce formulaire n’existe plus. Veuillez recharger la page.',
    missing: 'Veuillez remplir les champs requis.',
    email: 'Veuillez vérifier l’adresse e-mail.',
    phone: 'Veuillez vérifier le numéro de téléphone.',
    date: 'Veuillez vérifier la date.',
    time: 'Veuillez vérifier l’heure.',
    people: 'Veuillez indiquer un nombre de personnes entre 1 et 50.',
    'not-configured': 'Ce site ne peut pas encore recevoir de messages.',
    failed: 'Le message n’a pas pu être envoyé. Veuillez réessayer plus tard.',
    busy: 'Trop de messages en peu de temps. Veuillez réessayer dans quelques minutes.',
  },
  gsw: {
    'unknown-form': 'Das Formular git’s nüm. Lad d Siite neu.',
    missing: 'Füll bitte di markierte Fälder uus.',
    email: 'Prüef bitte d E-Mail-Adräss.',
    phone: 'Prüef bitte d Telefonnummere.',
    date: 'Prüef bitte s Datum.',
    time: 'Prüef bitte d Ziit.',
    people: 'Gib bitte aa, wie vill Lüt chömed (zwüsche 1 und 50).',
    'not-configured': 'Die Siite cha no kei Nachrichte empfange.',
    failed: 'D Nachricht hät nöd chönne gschickt werde. Probier’s spöter nomal.',
    busy: 'Z vill Nachrichte in churzer Ziit. Probier’s in es paar Minute nomal.',
  },
  it: {
    'unknown-form': 'Questo modulo non è più disponibile. Ricarica la pagina.',
    missing: 'Compila i campi obbligatori.',
    email: 'Controlla l’indirizzo e-mail.',
    phone: 'Controlla il numero di telefono.',
    date: 'Controlla la data.',
    time: 'Controlla l’ora.',
    people: 'Indica un numero di persone compreso tra 1 e 50.',
    'not-configured': 'Questo sito non può ancora ricevere messaggi.',
    failed: 'Non è stato possibile inviare il messaggio. Riprova più tardi.',
    busy: 'Troppi messaggi in poco tempo. Riprova fra qualche minuto.',
  },
  rm: {
    'unknown-form': 'Quest formular n’è betg pli disponibel. Chargiai danovamain la pagina.',
    missing: 'Empleni ils champs obligatorics.',
    email: 'Controllai l’adressa dad e-mail.',
    phone: 'Controllai il numer da telefon.',
    date: 'Controllai la data.',
    time: 'Controllai l’ura.',
    people: 'Inditgai in dumber da persunas tranter 1 e 50.',
    'not-configured': 'Questa pagina na po anc betg retschaiver messadis.',
    failed: 'Il messadi n’ha betg pudì vegnir tramess. Empruvai pli tard anc ina giada.',
    busy: 'Memia blers messadis en curt temp. Empruvai en intginas minutas anc ina giada.',
  },
  ru: {
    'unknown-form': 'Эта форма больше недоступна. Обновите страницу.',
    missing: 'Заполните обязательные поля.',
    email: 'Проверьте адрес электронной почты.',
    phone: 'Проверьте номер телефона.',
    date: 'Проверьте дату.',
    time: 'Проверьте время.',
    people: 'Укажите количество человек от 1 до 50.',
    'not-configured': 'Этот сайт пока не может принимать сообщения.',
    failed: 'Не удалось отправить сообщение. Попробуйте позже.',
    busy: 'Слишком много сообщений за короткое время. Попробуйте через несколько минут.',
  },
  en: {
    'unknown-form': 'This form no longer exists. Please reload the page.',
    missing: 'Please fill in the required fields.',
    email: 'Please check the email address.',
    phone: 'Please check the phone number.',
    date: 'Please check the date.',
    time: 'Please check the time.',
    people: 'Please give a number of people between 1 and 50.',
    'not-configured': 'This website cannot receive messages yet.',
    failed: 'The message could not be sent. Please try again later.',
    busy: 'Too many messages in a short time. Please try again in a few minutes.',
  },
};

export function problemText(lang: string, problem: FormProblem): string {
  const language = lang.toLowerCase().split('-')[0] as FormLocale;
  return (Object.hasOwn(MESSAGES, language) ? MESSAGES[language] : MESSAGES.en)[problem];
}

export function isProblem(value: string | undefined): value is FormProblem {
  return Boolean(value && Object.hasOwn(MESSAGES.en, value));
}
