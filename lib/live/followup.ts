// The follow-up email for an Experience guest. One email covers everything
// they ticked: the most important step first, then the rest, with a P.S. for
// prayer. Wording is from C127's own template document (2026-12-02), changed
// where Zane asked. Staff open it in their own email and can change anything.
// Nothing is sent by the hub.

/** Text, or words that link somewhere. Links show as words, never as written-out addresses. */
export type Bit = string | { text: string; href: string };
export type Para = Bit[];

export interface EmailSettings {
  fosterDates: string;
  fosterTrainingDates: string;
  fosterInfoUrl: string;
  fosterAdoptUrl: string;
  giveUrl: string;
  experienceUrl: string;
  prayerPointsUrl: string;
  talkUrl: string;
  myfamC127Url: string;
  catchUpCount: string;
}

export const SETTING_KEYS: Record<keyof EmailSettings, string> = {
  fosterDates: 'foster_dates',
  fosterTrainingDates: 'foster_training_dates',
  fosterInfoUrl: 'foster_info_url',
  fosterAdoptUrl: 'foster_adopt_url',
  giveUrl: 'give_url',
  experienceUrl: 'experience_url',
  prayerPointsUrl: 'prayer_points_url',
  talkUrl: 'talk_url',
  myfamC127Url: 'myfam_c127_url',
  catchUpCount: 'catch_up_count',
};

export function emailSettings(all: Record<string, string>): EmailSettings {
  const out = {} as EmailSettings;
  for (const [k, key] of Object.entries(SETTING_KEYS)) out[k as keyof EmailSettings] = (all[key] ?? '').trim();
  return out;
}

/** The parts of an email, in the order they appear. Fostering, then FAM, then a call, then giving. */
export const PARTS = ['foster', 'lead', 'serve', 'talk', 'give'] as const;
export type Part = (typeof PARTS)[number];
export type Extra = 'pray' | 'already-family' | 'already-career' | 'already-serving' | 'not-now';

/** Which part of the email each form choice belongs to. */
export const PART_OF: Record<string, Part | Extra> = {
  foster: 'foster',
  start_fam: 'lead',
  meal: 'serve',
  connect_weekly: 'serve',
  not_sure: 'talk',
  give: 'give',
  pray: 'pray',
  already_family: 'already-family',
  already_career: 'already-career',
  already_fam: 'already-serving',
  already_either: 'already-serving',
  not_now: 'not-now',
};

export interface Who {
  first: string;
  full: string;
}

export interface GuestEmailInput {
  first: string;
  steps: string[];
  describes: string[];
  /** Their church when it is in the hub. */
  church: { name: string; hasFam: boolean; myfamUrl: string } | null;
  /** A church they typed that is not matched yet. */
  churchTyped: string;
  /** An older answer, followed up in the one-time catch-up. */
  catchUp: boolean;
  sender: Who | null;
  /** Who follows up on each part, when known. */
  owners: Partial<Record<Part, Who>>;
  settings: EmailSettings;
}

export interface Email {
  subject: string;
  paragraphs: Para[];
  /** Short text message to go with it. */
  text: string;
  /** Things to fix in Settings before sending, such as missing foster dates. */
  missing: string[];
}

const link = (text: string, href: string): Bit => (href ? { text, href } : text);
const same = (a: Who | undefined, b: Who | null) => !!a && !!b && a.full.toLowerCase() === b.full.toLowerCase();

export function partsFor(steps: string[]): { parts: Part[]; extras: Extra[] } {
  const got = new Set(steps.map((s) => PART_OF[s]).filter(Boolean));
  return { parts: PARTS.filter((p) => got.has(p)), extras: (['pray', 'already-family', 'already-career', 'already-serving', 'not-now'] as Extra[]).filter((e) => got.has(e)) };
}

export function buildEmail(g: GuestEmailInput): Email {
  const s = g.settings;
  const missing: string[] = [];
  const { parts, extras } = partsFor(g.steps);
  const hello: Para = [`Hi ${g.first || 'there'},`];
  const senderName = g.sender?.full || 'The Commission 127 team';
  const sign: Para = [`With gratitude,\n${senderName}\nCommission 127`];
  const share: Para = ['One simple way to keep caring is to ', link('share the Vulnerable Child Experience', s.experienceUrl), ' with someone and invite them to come see it for themselves.'];
  const opening: Para[] = g.catchUp
    ? [[`Thank you for being one of the first ${s.catchUpCount || 'few hundred'} people to walk through the Vulnerable Child Experience at the Center for Care & Calling. We are so grateful you took the time to see foster care through the eyes of an 8-year-old, and we wanted to follow up on what you shared with us.`]]
    : [['Thank you so much for visiting the Center for Care & Calling and walking through the Vulnerable Child Experience. We are grateful you took the time to see foster care through the eyes of an 8-year-old, and we pray it helped bring new light to an often-invisible crisis happening right here in Central Florida.']];
  const why: Para = ['At Commission 127, we believe not all are called to foster, but all are called to care. Based on what you shared, we’re excited to help you take your next step.'];
  const prayLine = (): Bit[] => [
    'We’ve added you to our monthly newsletter, which includes specific ways to pray. Our team would also be glad to reach out and pray with you directly. Just reply and let us know.',
  ];
  const describes = g.describes.map((d) => d.toLowerCase());
  const isFosterFamily = extras.includes('already-family') || describes.some((d) => d.includes('foster/adoptive'));
  const isCareer = extras.includes('already-career') || describes.some((d) => d.includes('child welfare'));

  // Someone other than the sender who owns a part is named and copied.
  const by = (part: Part, mine: string, theirs: (name: string) => string, nobody: string) => {
    const o = g.owners[part];
    if (!o || same(o, g.sender)) return g.sender ? mine : nobody;
    return theirs(o.first || o.full);
  };

  const blocks: Para[] = [];
  for (const part of parts) {
    if (part === 'foster') {
      blocks.push([
        'We’re so excited to walk alongside you as you explore fostering or adopting. The easiest first step is one of the live Zoom Q&A foster care info sessions offered by our friends at Family Partnerships of Central Florida. They’re a no-pressure way to ask questions and learn more, with no commitment. ',
        ...(s.fosterInfoUrl
          ? ['They do ask that you ', link('register in advance', s.fosterInfoUrl), '.']
          : ['Just reply to this email and let us know which date you’d like to attend, and we’ll make sure you get the details.']),
      ]);
      if (s.fosterDates) blocks.push([`Upcoming info sessions:\n${s.fosterDates}`]);
      else missing.push('Foster info session dates');
      if (s.fosterTrainingDates) blocks.push([`When you’re ready for the next step, Foster Parent Training (also called pre-training) is coming up:\n${s.fosterTrainingDates}`]);
      blocks.push(['You can also watch a few helpful videos ', link('on our website', s.fosterAdoptUrl), '.']);
    }
    if (part === 'lead') {
      if (g.church?.hasFam)
        blocks.push([`We’re so excited that you’d like to help lead the ministry at ${g.church.name}. In a Family Advocacy Ministry, Advocates coordinate care, encourage volunteers, and make sure foster, adoptive and kinship families are supported in a healthy and sustainable way. Since your church already has a FAM, `, by('lead', 'I’ll connect you with the Advocate leading it. Just reply to this email.', (n) => `${n}, copied here, will connect you with the Advocate leading it.`, 'just reply to this email and we’ll connect you with the Advocate leading it.')]);
      else
        blocks.push([`We’re so excited that you’d like to help launch a Family Advocacy Ministry${g.church ? ` at ${g.church.name}` : ' at your church'}. Advocates are the leaders who build and guide the ministry: inviting others to serve, coordinating practical support for families, and working with Commission 127 to care for foster, adoptive and kinship families well. `, by('lead', 'I would love to help you take the next step and start a conversation with your church. Just reply to this email.', (n) => `${n}, copied here, would love to help you take the next step and start a conversation with your church.`, 'We would love to help you start a conversation with your church. Just reply to this email.')]);
    }
    if (part === 'serve') {
      if (g.church?.hasFam) {
        blocks.push([`Great news: ${g.church.name} is already connected with Commission 127 through a Family Advocacy Ministry (FAM). `, by('serve', 'I’m the C127 FAM coach who serves your church, and I’ll be your point of contact as you get connected.', (n) => `${n}, the C127 FAM coach who serves your church, is copied here and will be your point of contact.`, 'Your church’s FAM coach will be your point of contact.')]);
        if (g.church.myfamUrl) blocks.push(['When you’re ready, ', link('start your volunteer training on MyFAM', g.church.myfamUrl), '. Once you finish, your church’s Advocate will see that you’re ready to serve.']);
        else blocks.push(['When you’re ready, simply reply to this email and we’ll connect you with the Advocate leading your church’s FAM so you can take your next step toward serving.']);
      } else {
        const where = g.church
          ? `${g.church.name} doesn’t have a Family Advocacy Ministry yet, but `
          : 'Since you didn’t list a church, ';
        const rest = g.church
          ? by('serve', 'I’d love to talk with you about next steps with your church, or help connect you with a nearby team.', (n) => `${n}, copied here, would love to talk with you about next steps with your church, or help connect you with a nearby team.`, 'we’d love to talk with you about next steps with your church, or help connect you with a nearby team.')
          : by('serve', 'I’d love to see if there’s a team already serving, or getting ready to launch, near you.', (n) => `${n}, copied here, would love to see if there’s a team already serving, or getting ready to launch, near you.`, 'we’d love to see if there’s a team already serving, or getting ready to launch, near you.');
        blocks.push([`We’re so excited you’re interested in bringing a meal or helping support a local family. ${where}${rest}`]);
        if (s.myfamC127Url) blocks.push(['In the meantime, you can ', link('start your volunteer training on MyFAM', s.myfamC127Url), '.']);
      }
    }
    if (part === 'talk') {
      blocks.push([
        by('talk', 'I know you said it would be helpful to chat. We would love to give you a call. ', (n) => `I know you said it would be helpful to chat. ${n}, copied here, would love to give you a call. `, 'I know you said it would be helpful to chat. We would love to give you a call. '),
        ...(s.talkUrl ? ['If it’s easier, ', link('pick a time that works for you', s.talkUrl), '.'] : ['Just reply with a good time and the best number to reach you.']),
      ]);
    }
    if (part === 'give' && parts.length > 1) {
      blocks.push(['We’re also so grateful that you’d like to partner with Commission 127 financially. Your generosity helps more people see this often-invisible crisis and find their place in caring for vulnerable children and the families who welcome them. You can ', link('give here', s.giveUrl), ' whenever you’re ready.']);
    }
  }

  let subject: string;
  let body: Para[];
  let text: string;
  const first = g.first || 'there';
  const me = g.sender?.first ? `it's ${g.sender.first} from Commission 127` : 'this is Commission 127';

  if (parts.length === 1 && parts[0] === 'give') {
    // Giving only: a personal thank-you from whoever looks after giving.
    subject = 'Thank you for wanting to give';
    body = [
      hello,
      ...opening,
      ['Thank you for wanting to partner with Commission 127 financially. Your generosity helps more people see this often-invisible crisis and find their place in caring for vulnerable children and the families who welcome them.'],
      ['I’d love to tell you more about where gifts go. You can also ', link('give here', s.giveUrl), ' whenever you’re ready.'],
      share,
      sign,
    ];
    text = `Hi ${first}, ${me}. Thank you for walking through the Vulnerable Child Experience, and for wanting to give! I'd love to tell you more about where gifts go. Is there a good time to call?`;
  } else if (parts.length > 0) {
    subject = g.catchUp ? 'Following up from the Vulnerable Child Experience' : 'Thank you for taking your next step';
    body = [hello, ...opening, why, ...blocks, ['Thank you for caring and for being willing to take your next step.'], share, sign];
    if (extras.includes('pray')) body.push(['P.S. ', ...prayLine()]);
    text = parts[0] === 'foster'
      ? `Hi ${first}, ${me}. Thank you for walking through the Vulnerable Child Experience! I just emailed you the upcoming fostering info sessions. Let me know if you have any questions.`
      : `Hi ${first}, ${me}. Thank you for walking through the Vulnerable Child Experience! I just emailed you about your next step. Let me know if you have any questions.`;
  } else if (extras.includes('pray')) {
    subject = 'Thank you for praying with us';
    body = [hello, ...opening, ['We’re so grateful that you’re willing to pray for the children, families, caseworkers and situations touched by foster care. ', ...prayLine()], share, sign];
    text = `Hi ${first}, ${me}. Thank you for walking through the Vulnerable Child Experience, and for praying with us! We'd be glad to pray with you directly anytime.`;
  } else if (isFosterFamily) {
    subject = 'Thank you for visiting the Vulnerable Child Experience';
    body = [
      hello,
      ...opening,
      ['We are especially grateful for the way you continue to say yes, day after day, in truly hard and holy places. Commission 127 wants to keep walking alongside you, and we are always ready to pray specifically for you or the situation you find yourself in. Please don’t hesitate to reach out, or drop by the Center for a massage, time in the prayer room, coffee, or just a moment to yourself.'],
      ['Now that you have walked through the Experience, we hope you’ll consider ', link('sharing it with others', s.experienceUrl), ' and inviting them to come see it for themselves. As more people become aware and take their next step, more children in foster care can experience love in well-supported families.'],
      sign,
    ];
    text = `Hi ${first}, ${me}. Thank you for walking through the Vulnerable Child Experience, and for all you do as a foster family. We're always here to pray with you.`;
  } else if (isCareer) {
    subject = 'Thank you for visiting the Vulnerable Child Experience';
    body = [
      hello,
      ['Thank you so much for visiting the Center for Care & Calling and walking through the Vulnerable Child Experience. We hope it was a reminder of what foster care can look like through the eyes of an 8-year-old, and a reminder to you that you matter in your role.'],
      ['We are especially grateful for the way you continue to say yes, day after day, in truly hard and holy places. Commission 127 wants to keep walking alongside you, and we are always ready to pray specifically for you or the situation you find yourself in. Please don’t hesitate to reach out, or drop by the Center for a ', link('massage', 'https://c127.org/massage'), ', a calm place to work, coffee, or just a moment to yourself.'],
      ['Now that you have walked through the Experience, we hope you’ll consider ', link('sharing it with others', s.experienceUrl), ' and inviting them to come see it for themselves.'],
      sign,
    ];
    text = `Hi ${first}, ${me}. Thank you for walking through the Vulnerable Child Experience, and for the work you do in child welfare. You matter in your role!`;
  } else if (extras.includes('not-now')) {
    subject = 'Thank you for visiting the Vulnerable Child Experience';
    body = [
      hello,
      ...opening,
      ['We completely understand that this may not be the right season for you to take a next step, and we are still so grateful you came. Thank you for taking the time to become more aware of the often-invisible crisis facing children and families in foster care. The door is always open if the season changes.'],
      share,
      sign,
    ];
    text = `Hi ${first}, ${me}. Thank you for walking through the Vulnerable Child Experience. We're so grateful you came!`;
  } else {
    subject = 'Thank you for visiting the Vulnerable Child Experience';
    body = [hello, ...opening, ['You are already part of this work, and we are so grateful for it. If there is anything we can do to support you, please let us know.'], share, sign];
    text = `Hi ${first}, ${me}. Thank you for walking through the Vulnerable Child Experience, and for all you already do!`;
  }
  if (!s.experienceUrl) missing.push('Experience reservation link');
  if (parts.includes('give') && !s.giveUrl) missing.push('Giving link');
  return { subject, paragraphs: body, text, missing: [...new Set(missing)] };
}

const escapeHtml = (v: string) => v.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Formatted email, with links as words. For pasting into Gmail. */
export function toHtml(e: Email): string {
  return e.paragraphs
    .map((p) => `<p>${p.map((b) => (typeof b === 'string' ? escapeHtml(b) : `<a href="${escapeHtml(b.href)}">${escapeHtml(b.text)}</a>`)).join('').replace(/\n/g, '<br>')}</p>`)
    .join('');
}

/** Plain email. Links show as words with the address after, for mail apps that cannot take formatting. */
export function toPlain(e: Email): string {
  return e.paragraphs.map((p) => p.map((b) => (typeof b === 'string' ? b : `${b.text} (${b.href})`)).join('')).join('\n\n');
}
