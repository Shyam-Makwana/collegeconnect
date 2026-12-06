import { z } from 'zod';

export const COLLEGE = 'Alder Bay College';
export const FIRST_CLASS = 1998;

export const LIMITS = {
  sessionMs: 7 * 86400_000,
  codeMs: 10 * 60_000,
  lockMs: 15 * 60_000,
  maxFailedLogins: 5,
  maxPendingMentorRequests: 3,
  pageSize: 24,
} as const;

export type Role = 'student' | 'alumnus' | 'admin';
export type Status = 'pending' | 'active' | 'rejected' | 'suspended';
export type Me = {
  id: string; email: string; role: Role; first_name: string; last_name: string; status: Status; review_note: string | null;
  email_verified: number; is_demo: number; grad_year: number | null;
};

export const DEGREES = ['B.A.', 'B.S.', 'B.Eng.', 'B.B.A.', 'M.S.', 'M.B.A.', 'M.A.', 'Ph.D.'] as const;
export const MAJORS = [
  'Computer Science', 'Mechanical Engineering', 'Electrical Engineering', 'Civil Engineering', 'Business Administration', 'Economics',
  'Biology', 'Chemistry', 'Mathematics', 'Psychology', 'English', 'Design', 'Environmental Science', 'Data Science',
] as const;
export const EVENT_KINDS = { reunion: 'Reunion', talk: 'Talk', networking: 'Networking', career: 'Career fair', online: 'Online' } as const;
export type EventKind = keyof typeof EVENT_KINDS;
export const JOB_KINDS = { full_time: 'Full time', part_time: 'Part time', internship: 'Internship', contract: 'Contract' } as const;
export type JobKind = keyof typeof JOB_KINDS;

const COMMON = ['password', 'password1', 'password123', '1234567890', 'qwertyuiop', 'iloveyou12', 'letmein123', 'welcome123', 'alderbay12', 'abcdefghij'];
const thisYear = () => new Date().getUTCFullYear();

const text = (min: number, max: number, label: string) =>
  z.string().trim().min(min, min > 1 ? `${label} needs at least ${min} characters` : `Enter ${label.toLowerCase()}`).max(max, `${label} is too long`);
const optText = (max: number, label: string) => z.string().trim().max(max, `${label} is too long`).optional().nullable().transform((s) => s || null);
const year = (label: string) => z.coerce.number({ message: `Enter ${label.toLowerCase()}` }).int(`${label} must be a year`).min(1950, `${label} looks too early`).max(2100, `${label} looks too late`);

export const email = z.string().trim().toLowerCase().email('Enter a valid email');
export const password = z.string().min(10, 'Use at least 10 characters').max(200)
  .refine((p) => !COMMON.includes(p.toLowerCase()), 'This password is too common');
const url = z.string().trim().max(300).optional().nullable()
  .transform((s) => s || null)
  .refine((s) => !s || /^https:\/\/[^\s]+\.[^\s]+$/i.test(s), 'Use a full link that starts with https://');

export const skillsField = z.union([z.string(), z.array(z.string())]).optional().transform((v) => {
  const list = (Array.isArray(v) ? v : (v ?? '').split(',')).map((s) => s.trim()).filter(Boolean);
  return [...new Set(list.map((s) => s.slice(0, 40)))].slice(0, 15).join(', ');
});

const profileBase = {
  grad_year: year('Graduation year'),
  degree: z.enum(DEGREES, { message: 'Pick a degree' }),
  major: text(2, 80, 'Major'),
};

export const signupSchema = z.object({
  role: z.enum(['student', 'alumnus']),
  first_name: text(1, 60, 'First name'),
  last_name: text(1, 60, 'Last name'),
  email,
  password,
  ...profileBase,
  company: optText(100, 'Company'),
  job_title: optText(100, 'Job title'),
}).superRefine((d, ctx) => {
  const y = thisYear();
  if (d.role === 'alumnus' && d.grad_year > y) ctx.addIssue({ code: 'custom', path: ['grad_year'], message: 'Alumni have already graduated. Pick this year or earlier.' });
  if (d.role === 'student' && (d.grad_year < y || d.grad_year > y + 6)) ctx.addIssue({ code: 'custom', path: ['grad_year'], message: `Students graduate between ${y} and ${y + 6}.` });
});

export const loginSchema = z.object({ email, password: z.string().min(1, 'Enter your password').max(200) });
export const codeSchema = z.object({ challenge: z.string().min(10), code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6 digit code') });
export const forgotSchema = z.object({ email });
export const resetSchema = z.object({ token: z.string().min(20), password });
export const passwordChangeSchema = z.object({ current: z.string().min(1, 'Enter your current password'), next: password });

export const profileSchema = z.object({
  first_name: text(1, 60, 'First name'),
  last_name: text(1, 60, 'Last name'),
  ...profileBase,
  headline: optText(120, 'Headline'),
  bio: optText(1200, 'About'),
  city: optText(80, 'City'),
  skills: skillsField,
  linkedin: url,
  open_to_mentor: z.boolean().optional().default(false),
});

export const careerSchema = z.object({
  company: text(1, 100, 'Company'),
  title: text(1, 100, 'Title'),
  city: optText(80, 'City'),
  start_year: year('Start year'),
  end_year: z.union([year('End year'), z.literal(''), z.null()]).optional().transform((v) => (v === '' || v === undefined ? null : v)),
  summary: optText(500, 'Summary'),
}).refine((d) => d.end_year === null || d.end_year >= d.start_year, { path: ['end_year'], message: 'End year cannot be before the start year' })
  .refine((d) => d.start_year <= thisYear() + 1, { path: ['start_year'], message: 'Start year is in the future' });

export const eventSchema = z.object({
  title: text(4, 120, 'Title'),
  kind: z.enum(Object.keys(EVENT_KINDS) as [EventKind, ...EventKind[]], { message: 'Pick a kind' }),
  description: text(20, 2000, 'Description'),
  starts_at: z.coerce.number().int().positive('Pick a start time'),
  ends_at: z.coerce.number().int().positive('Pick an end time'),
  location: text(2, 160, 'Location'),
  capacity: z.coerce.number().int('Capacity must be a whole number').min(2, 'Capacity must be at least 2').max(5000, 'Capacity can be at most 5000'),
}).refine((d) => d.ends_at > d.starts_at, { path: ['ends_at'], message: 'The end must be after the start' });

export const jobSchema = z.object({
  title: text(3, 120, 'Title'),
  company: text(1, 100, 'Company'),
  city: text(2, 80, 'City'),
  remote: z.boolean().optional().default(false),
  kind: z.enum(Object.keys(JOB_KINDS) as [JobKind, ...JobKind[]], { message: 'Pick a job type' }),
  description: text(40, 4000, 'Description'),
  apply_url: url,
});

export const mentorRequestSchema = z.object({
  mentor_id: z.string().min(1),
  topic: text(3, 100, 'Topic'),
  message: text(20, 1000, 'Message'),
});
export const mentorReplySchema = z.object({ decision: z.enum(['accepted', 'declined']), reply: optText(1000, 'Reply') });
export const messageSchema = z.object({ body: text(1, 2000, 'Message') });

export const adminRecordSchema = z.object({
  first_name: text(1, 60, 'First name'),
  last_name: text(1, 60, 'Last name'),
  email,
  ...profileBase,
  company: optText(100, 'Company'),
  job_title: optText(100, 'Job title'),
  city: optText(80, 'City'),
  skills: skillsField,
});

export const classMark = (y: number | null | undefined) => (y ? `’${String(y).slice(-2)}` : '');
