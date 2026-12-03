import type { SupabaseClient } from '@supabase/supabase-js';
import { all } from '../db';
import type { CareCommunity, Child, Church, Family, FamilyMember, Feedback, FollowUp, Interaction, LiveData, NextStep, Onboarding, Person, PersonRole, Response, Staff, Visit } from './types';

/* eslint-disable @typescript-eslint/no-explicit-any */
export const toStaff = (r: any): Staff => ({ id: r.id, name: r.name, team: r.team ?? '', email: r.email ?? '' });

export const toChurch = (r: any): Church => ({
  id: r.id, name: r.name, campus: r.campus ?? '', status: r.status, street: r.street ?? '', city: r.town ?? '', state: r.state ?? '', zip: r.zip ?? '',
  county: r.county ?? '', lat: r.lat ?? null, lng: r.lng ?? null, website: r.website ?? '', coachId: r.coach_id, coachPriority: r.coach_priority ?? 'Normal', famActivities: r.fam_activities ?? [],
  famStartedOn: r.launched_on ?? '', agreementSignedOn: r.agreement_signed_on ?? '', nextStep: r.next_step ?? '', nextContactOn: r.next_contact_on ?? '', notes: r.notes ?? '', createdAt: r.created_at,
  myfamUrl: r.myfam_url ?? '',
});

export const toPerson = (r: any): Person => ({ id: r.id, firstName: r.first_name, lastName: r.last_name ?? '', email: r.email ?? '', phone: r.phone ?? '', street: r.street ?? '', city: r.city ?? '', state: r.state ?? '', zip: r.zip ?? '', county: r.county ?? '', lat: r.lat ?? null, lng: r.lng ?? null, notes: r.notes ?? '',
  homeChurchId: r.home_church_id, homeChurchText: r.home_church_text ?? '', ownerId: r.owner_id ?? null, events: r.events ?? [], createdAt: r.created_at,
});

const dateOnly = (v: string | null) => (v ? String(v).slice(0, 10) : '');
export const toOnboarding = (r: any): Onboarding => ({
  personId: r.person_id, churchId: r.church_id, step: r.step, preClinicCallOn: dateOnly(r.pre_clinic_call_on), clinicCompletedOn: dateOnly(r.clinic_completed_on),
  clinicNote: r.clinic_note ?? '', postClinicCallOn: dateOnly(r.post_clinic_call_on), famBasicsCompletedOn: dateOnly(r.fam_basics_completed_on),
  myfamTrainingOn: dateOnly(r.myfam_training_on), promoted: !!r.promoted, nextContactOn: dateOnly(r.next_contact_on), details: r.details ?? '',
  mlsCall: !!r.mls_call, mlsPrayer: !!r.mls_prayer,
});

export function onboardingColumns(p: Partial<Onboarding>): Record<string, unknown> {
  const c: Record<string, unknown> = {};
  const dates: [keyof Onboarding, string][] = [['preClinicCallOn', 'pre_clinic_call_on'], ['clinicCompletedOn', 'clinic_completed_on'], ['postClinicCallOn', 'post_clinic_call_on'], ['famBasicsCompletedOn', 'fam_basics_completed_on'], ['myfamTrainingOn', 'myfam_training_on'], ['nextContactOn', 'next_contact_on']];
  for (const [k, col] of dates) if (p[k] !== undefined) c[col] = (p[k] as string) || null;
  if (p.step !== undefined) c.step = p.step;
  if (p.promoted !== undefined) c.promoted = p.promoted;
  if (p.mlsCall !== undefined) c.mls_call = p.mlsCall;
  if (p.mlsPrayer !== undefined) c.mls_prayer = p.mlsPrayer;
  if (p.details !== undefined) c.details = orNull(p.details);
  if (p.clinicNote !== undefined) c.clinic_note = orNull(p.clinicNote);
  return c;
}

export const toRole = (r: any): PersonRole => ({ id: r.id, personId: r.person_id, role: r.role, churchId: r.church_id, title: r.title ?? '', status: r.status });

export const toFamily = (r: any): Family => ({
  id: r.id, name: r.name, homeTypes: r.home_types ?? [], familyStatus: r.family_status, careStatus: r.care_status, maritalStatus: r.marital_status ?? '',
  street: r.street ?? '', unit: r.unit ?? '', city: r.town ?? '', state: r.state ?? '', zip: r.zip ?? '', county: r.county ?? '', lat: r.lat ?? null, lng: r.lng ?? null,
  homeChurchId: r.home_church_id, homeChurchText: r.home_church_text ?? '', servingChurchId: r.church_id, servingChurchText: r.serving_church_text ?? '', prayerRequest: r.prayer_request ?? '',
  nextContactOn: r.next_contact_on ?? '', notes: r.notes ?? '', createdAt: r.created_at,
});

export const toMember = (r: any): FamilyMember => ({ familyId: r.family_id, personId: r.person_id, relationship: r.relationship, isPrimary: r.is_primary });

export const toChild = (r: any): Child => ({ id: r.id, familyId: r.family_id, firstName: r.first_name ?? '', birthYear: r.birth_year, relationship: r.relationship, inHome: r.in_home, notes: r.notes ?? '' });

export const toCareCommunity = (r: any): CareCommunity => ({ id: r.id, familyId: r.family_id, churchId: r.church_id, status: r.status, launchedOn: r.launched_on ?? '', closedOn: r.closed_on ?? '' });

export const toInteraction = (r: any): Interaction => ({
  id: r.id, at: r.at, method: r.method, reached: r.reached, summary: r.summary ?? '', subject: r.subject ?? '', body: r.body ?? '', familyId: r.family_id, personId: r.person_id, churchId: r.church_id, loggedBy: r.logged_by, loggedByName: r.logged_by_name ?? '',
});
export const toNextStep = (r: any): NextStep => ({ key: r.key, label: r.label, track: r.track, action: r.action ?? '', route: r.route, ownerId: r.owner_id, fallbackOwnerId: r.fallback_owner_id ?? null, onlyAlone: !!r.only_alone, sort: r.sort, active: r.active });

export const toResponse = (r: any): Response => ({
  id: r.id, submittedAt: r.submitted_at, personId: r.person_id, firstName: r.first_name ?? '', lastName: r.last_name ?? '', email: r.email ?? '', phone: r.phone ?? '',
  homeChurchText: r.home_church_text ?? '', churchId: r.church_id, wallWords: r.wall_words ?? '', feeling: r.feeling ?? '', heardFrom: r.heard_from ?? '',
  nextSteps: r.next_steps ?? [], describes: r.describes ?? [], comments: r.comments ?? '', likelyToInvite: r.likely_to_invite, social: r.social ?? '', source: r.source,
});

export const toFollowUp = (r: any): FollowUp => ({
  id: r.id, stage: r.stage, staffId: r.coach_id, queue: r.queue, title: r.title, about: r.about ?? '', dueOn: r.due_on, personId: r.person_id, churchId: r.church_id,
  responseId: r.response_id, nextStepKey: r.next_step_key, outcome: r.outcome ?? '', remindOn: r.remind_on ?? '',
});

export const toFeedback = (r: any): Feedback => ({
  id: r.id, createdAt: r.created_at, authorName: r.author_name ?? '', authorEmail: r.author_email ?? '', kind: r.kind, message: r.message, pagePath: r.page_path ?? '',
  pageLabel: r.page_label ?? '', screen: r.screen ?? '', status: r.status, builderNote: r.builder_note ?? '', resolvedAt: r.resolved_at ?? '',
});

export const toVisit = (r: any): Visit => ({ id: r.id, visitedOn: r.visited_on, personId: r.person_id, name: r.group_name ?? '', visitType: r.visit_type });
/* eslint-enable @typescript-eslint/no-explicit-any */

const orNull = (v: string | null | undefined) => (v && v.trim() ? v.trim() : null);

/** App field names to database columns. Only the fields present in the patch are written. */
export function familyColumns(p: Partial<Family>): Record<string, unknown> {
  const c: Record<string, unknown> = {};
  if (p.name !== undefined) c.name = p.name.trim();
  if (p.homeTypes !== undefined) c.home_types = p.homeTypes;
  if (p.familyStatus !== undefined) c.family_status = p.familyStatus;
  if (p.careStatus !== undefined) c.care_status = p.careStatus;
  if (p.maritalStatus !== undefined) c.marital_status = orNull(p.maritalStatus);
  if (p.street !== undefined) c.street = orNull(p.street);
  if (p.unit !== undefined) c.unit = orNull(p.unit);
  if (p.city !== undefined) c.town = orNull(p.city);
  if (p.state !== undefined) c.state = orNull(p.state);
  if (p.zip !== undefined) c.zip = orNull(p.zip);
  if (p.county !== undefined) c.county = orNull(p.county);
  if (p.lat !== undefined) c.lat = p.lat;
  if (p.lng !== undefined) c.lng = p.lng;
  // A new address is looked up again for the map.
  if (p.lat === undefined && (p.street !== undefined || p.city !== undefined || p.zip !== undefined)) c.lat = c.lng = null;
  if (p.homeChurchId !== undefined) c.home_church_id = p.homeChurchId;
  if (p.homeChurchText !== undefined) c.home_church_text = orNull(p.homeChurchText);
  if (p.servingChurchId !== undefined) c.church_id = p.servingChurchId;
  if (p.servingChurchText !== undefined) c.serving_church_text = orNull(p.servingChurchText);
  if (p.prayerRequest !== undefined) c.prayer_request = orNull(p.prayerRequest);
  if (p.nextContactOn !== undefined) c.next_contact_on = orNull(p.nextContactOn);
  if (p.notes !== undefined) c.notes = orNull(p.notes);
  return c;
}

export function personColumns(p: Partial<Person>): Record<string, unknown> {
  const c: Record<string, unknown> = {};
  if (p.firstName !== undefined) c.first_name = p.firstName.trim();
  if (p.lastName !== undefined) c.last_name = orNull(p.lastName);
  if (p.email !== undefined) c.email = orNull(p.email);
  if (p.phone !== undefined) c.phone = orNull(p.phone);
  if (p.street !== undefined) c.street = orNull(p.street);
  if (p.city !== undefined) c.city = orNull(p.city);
  if (p.state !== undefined) c.state = orNull(p.state);
  if (p.zip !== undefined) c.zip = orNull(p.zip);
  if (p.county !== undefined) c.county = orNull(p.county);
  if (p.lat !== undefined) c.lat = p.lat;
  if (p.lng !== undefined) c.lng = p.lng;
  // A new address is looked up again for the map.
  if (p.lat === undefined && (p.street !== undefined || p.city !== undefined || p.zip !== undefined)) c.lat = c.lng = null;
  if (p.notes !== undefined) c.notes = orNull(p.notes);
  if (p.homeChurchId !== undefined) c.home_church_id = p.homeChurchId;
  if (p.ownerId !== undefined) c.owner_id = p.ownerId;
  if (p.homeChurchText !== undefined) c.home_church_text = orNull(p.homeChurchText);
  return c;
}

export function churchColumns(p: Partial<Church>): Record<string, unknown> {
  const c: Record<string, unknown> = {};
  if (p.name !== undefined) c.name = p.name.trim();
  if (p.campus !== undefined) c.campus = orNull(p.campus);
  if (p.status !== undefined) c.status = p.status;
  if (p.street !== undefined) c.street = orNull(p.street);
  if (p.city !== undefined) c.town = orNull(p.city);
  if (p.state !== undefined) c.state = orNull(p.state);
  if (p.zip !== undefined) c.zip = orNull(p.zip);
  if (p.county !== undefined) c.county = orNull(p.county);
  if (p.lat !== undefined) c.lat = p.lat;
  if (p.lng !== undefined) c.lng = p.lng;
  // A new address is looked up again for the map.
  if (p.lat === undefined && (p.street !== undefined || p.city !== undefined || p.zip !== undefined)) c.lat = c.lng = null;
  if (p.website !== undefined) c.website = orNull(p.website);
  if (p.coachId !== undefined) c.coach_id = p.coachId;
  if (p.coachPriority !== undefined) c.coach_priority = p.coachPriority;
  if (p.famActivities !== undefined) c.fam_activities = p.famActivities;
  if (p.famStartedOn !== undefined) c.launched_on = orNull(p.famStartedOn);
  if (p.agreementSignedOn !== undefined) c.agreement_signed_on = orNull(p.agreementSignedOn);
  if (p.nextStep !== undefined) c.next_step = orNull(p.nextStep);
  if (p.nextContactOn !== undefined) c.next_contact_on = orNull(p.nextContactOn);
  if (p.notes !== undefined) c.notes = orNull(p.notes);
  if (p.myfamUrl !== undefined) c.myfam_url = orNull(p.myfamUrl);
  return c;
}

/** Read everything the Live tool shows. Row level security decides what comes back. */
export async function loadLive(sb: SupabaseClient): Promise<LiveData> {
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const [staff, churches, people, roles, families, members, children, ccs, interactions, dismissals, nextSteps, responses, tasks, visits, feedback, profiles, settingRows, onboardingRows] = await Promise.all([
    all<any>(sb, 'coaches'), all<any>(sb, 'churches'), all<any>(sb, 'people'), all<any>(sb, 'person_roles'), all<any>(sb, 'families'),
    all<any>(sb, 'family_members'), all<any>(sb, 'children'), all<any>(sb, 'care_communities'), all<any>(sb, 'interactions', 'at'), all<any>(sb, 'review_dismissals', 'decided_at'),
    all<any>(sb, 'next_step_options', 'sort'), all<any>(sb, 'vce_responses', 'submitted_at'), all<any>(sb, 'tasks', 'due_on'), all<any>(sb, 'visits', 'visited_on'), all<any>(sb, 'feedback'),
    sb.from('profiles').select('id, full_name'),
    sb.from('hub_settings').select('key, value'),
    sb.from('advocate_onboarding').select('*'),
  ]);
  /* eslint-enable @typescript-eslint/no-explicit-any */
  const userNames: Record<string, string> = {};
  for (const p of profiles.data ?? []) if (p.full_name) userNames[p.id] = p.full_name;
  return {
    staff: staff.map(toStaff).sort((a, b) => a.name.localeCompare(b.name)),
    churches: churches.map(toChurch).sort((a, b) => a.name.localeCompare(b.name)),
    people: people.map(toPerson),
    roles: roles.map(toRole),
    families: families.map(toFamily).sort((a, b) => a.name.localeCompare(b.name)),
    members: members.map(toMember),
    children: children.map(toChild),
    careCommunities: ccs.map(toCareCommunity),
    interactions: interactions.map(toInteraction),
    nextSteps: nextSteps.map(toNextStep).sort((a, b) => a.sort - b.sort),
    responses: responses.map(toResponse),
    followUps: tasks.filter((t) => t.kind === 'Experience follow-up').map(toFollowUp),
    visits: visits.map(toVisit),
    feedback: feedback.map(toFeedback),
    userNames,
    dismissed: dismissals.map((d) => `${d.kind}:${d.key}`),
    // Read on its own: a database without the settings table still loads.
    onboarding: (onboardingRows.data ?? []).map(toOnboarding),
    settings: Object.fromEntries((settingRows.data ?? []).map((r: { key: string; value: string }) => [r.key, r.value ?? ''])),
  };
}
