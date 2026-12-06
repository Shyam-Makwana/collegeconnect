import type { EventKind, JobKind } from '../shared/schema';

export const DEMO = {
  student: { id: 'demo-student', email: 'student@collegeconnect.test', first: 'Nia', last: 'Okafor', role: 'student' },
  alumnus: { id: 'demo-alumnus', email: 'alumnus@collegeconnect.test', first: 'Marcus', last: 'Bell', role: 'alumnus' },
  admin: { id: 'demo-admin', email: 'admin@collegeconnect.test', first: 'Helen', last: 'Park', role: 'admin' },
} as const;

type Job = [company: string, title: string, city: string, start: number, end: number | null, summary: string | null];
export type SeedPerson = {
  id: string; first: string; last: string; role: 'student' | 'alumnus'; status: 'active' | 'pending' | 'rejected'; year: number; degree: string; major: string;
  city: string | null; headline: string | null; bio: string | null; skills: string; mentor: boolean; jobs: Job[]; note?: string;
};

const p = (id: string, first: string, last: string, year: number, degree: string, major: string, city: string, skills: string, mentor: boolean, jobs: Job[], headline?: string, bio?: string): SeedPerson =>
  ({ id, first, last, role: 'alumnus', status: 'active', year, degree, major, city, skills, mentor, jobs, headline: headline ?? null, bio: bio ?? null });

export const MARCUS: SeedPerson = p('demo-alumnus', 'Marcus', 'Bell', 2014, 'B.Eng.', 'Mechanical Engineering', 'Seattle, WA', 'Robotics, CAD, Product design, Hardware testing, Team leadership', true, [
  ['Tidewater Robotics', 'Senior Product Engineer', 'Seattle, WA', 2020, null, 'Leads the gripper team for warehouse robots, from first sketch to factory line.'],
  ['Kestrel Motors', 'Mechanical Engineer', 'Detroit, MI', 2016, 2020, 'Designed battery enclosures and ran crash test reviews.'],
  ['Kestrel Motors', 'Engineering Intern', 'Detroit, MI', 2013, 2014, 'Summer internship on the chassis team.'],
], 'I build robot hands for a living and still use the lathe skills from Hollis Hall.',
'I came to Alder Bay for the robotics club and stayed for the people. These days I lead a hardware team in Seattle. Happy to talk with students about internships, grad school versus industry, and getting your first engineering job.');

export const ALUMNI: SeedPerson[] = [
  MARCUS,
  p('al-priya', 'Priya', 'Raman', 2012, 'B.S.', 'Computer Science', 'San Francisco, CA', 'Python, Machine learning, Data engineering, Interviewing', true, [
    ['Cedar Analytics', 'Engineering Manager', 'San Francisco, CA', 2019, null, 'Runs the data platform group of 14 engineers.'],
    ['Lumen Health', 'Software Engineer', 'Boston, MA', 2012, 2019, 'Built the scheduling system used by 40 clinics.'],
  ], 'Engineering manager. I hire new grads every year.', 'I mentor two or three students each year. Ask me about software interviews, resumes, and moving across the country for a first job.'),
  p('al-james', 'James', 'Whitaker', 2008, 'B.B.A.', 'Business Administration', 'Chicago, IL', 'Finance, Startups, Fundraising, Sales', true, [
    ['Harbor and Finch Capital', 'Partner', 'Chicago, IL', 2017, null, 'Invests in early stage climate and logistics companies.'],
    ['Granite Trust Bank', 'Associate', 'Chicago, IL', 2008, 2014, 'Commercial lending.'],
    ['Wayfare Freight', 'Cofounder and COO', 'Chicago, IL', 2014, 2017, 'Grew a freight brokerage to 60 people before it was acquired.'],
  ], 'Investor. Former founder. Class of 2008 rep.'),
  p('al-sofia', 'Sofia', 'Marquez', 2016, 'B.S.', 'Biology', 'Boston, MA', 'Lab research, Genomics, Grant writing, Public speaking', true, [
    ['Northwind Bio', 'Research Scientist', 'Boston, MA', 2021, null, 'Gene therapy research for rare diseases.'],
    ['Tufts Medical Lab', 'Research Assistant', 'Boston, MA', 2016, 2018, 'Lab work while applying to grad school.'],
  ], 'Scientist working on gene therapy.', 'Ph.D. after Alder Bay, now in biotech. I can help with research careers and grad school applications.'),
  p('al-ethan', 'Ethan', 'Cho', 2019, 'B.S.', 'Computer Science', 'Seattle, WA', 'TypeScript, React, Cloud, Accessibility', false, [
    ['Lumen Studio', 'Frontend Engineer', 'Seattle, WA', 2021, null, 'Builds design tools used by small agencies.'],
    ['Pinecrest Software', 'Junior Developer', 'Portland, OR', 2019, 2021, 'Web apps for local government.'],
  ]),
  p('al-grace', 'Grace', 'Adeyemi', 2010, 'M.B.A.', 'Business Administration', 'New York, NY', 'Marketing, Brand strategy, Leadership, Negotiation', true, [
    ['Brightline Media', 'VP of Marketing', 'New York, NY', 2018, null, 'Leads brand and growth for a streaming network.'],
    ['Oakridge Consumer Goods', 'Brand Manager', 'Cincinnati, OH', 2010, 2018, 'Ran three household brands.'],
  ], 'Marketing leader. Ask me about career switches.'),
  p('al-liam', 'Liam', 'O\'Connell', 2015, 'B.Eng.', 'Civil Engineering', 'Denver, CO', 'Structural design, AutoCAD, Project management', false, [
    ['Summit Infrastructure', 'Project Engineer', 'Denver, CO', 2018, null, 'Bridges and transit stations on the Front Range.'],
    ['City of Alder Bay', 'Engineer in Training', 'Alder Bay, OR', 2015, 2018, 'Road and storm drain projects in town.'],
  ]),
  p('al-hana', 'Hana', 'Suzuki', 2018, 'B.A.', 'Design', 'Portland, OR', 'UX research, Figma, Design systems, Illustration', true, [
    ['Pinecrest Software', 'Senior Product Designer', 'Portland, OR', 2022, null, 'Owns the design system across five products.'],
    ['Fernhill Agency', 'Designer', 'Portland, OR', 2018, 2022, 'Brand and web work for nonprofits.'],
  ], 'Product designer. Portfolio reviews any time.'),
  p('al-omar', 'Omar', 'Haddad', 2011, 'B.S.', 'Electrical Engineering', 'Austin, TX', 'Embedded systems, C, PCB design, Power electronics', true, [
    ['Bluepoint Energy', 'Principal Engineer', 'Austin, TX', 2016, null, 'Designs inverters for home solar.'],
    ['Texas Instruments', 'Applications Engineer', 'Dallas, TX', 2011, 2016, 'Helped customers design with power chips.'],
  ]),
  p('al-emily', 'Emily', 'Hart', 2020, 'B.S.', 'Data Science', 'Chicago, IL', 'SQL, Python, Statistics, Dashboards', false, [
    ['Granite Trust Bank', 'Data Analyst', 'Chicago, IL', 2020, null, 'Fraud and risk reporting.'],
  ]),
  p('al-david', 'David', 'Kowalski', 2005, 'B.A.', 'Economics', 'Washington, DC', 'Policy, Economics, Writing, Public sector', true, [
    ['Federal Reserve Board', 'Senior Economist', 'Washington, DC', 2013, null, 'Research on regional labor markets.'],
    ['Brookfield Institute', 'Research Associate', 'Washington, DC', 2005, 2009, 'Policy research.'],
  ], 'Economist. Class of 2005.'),
  p('al-maya', 'Maya', 'Lindqvist', 2017, 'B.S.', 'Environmental Science', 'Portland, OR', 'GIS, Field research, Climate policy', false, [
    ['Cascade Conservation Trust', 'Program Manager', 'Portland, OR', 2020, null, 'Runs river restoration projects.'],
  ]),
  p('al-kwame', 'Kwame', 'Mensah', 2013, 'B.S.', 'Mathematics', 'New York, NY', 'Quant finance, Python, Statistics, C++', true, [
    ['Meridian Quant', 'Vice President', 'New York, NY', 2018, null, 'Builds trading models.'],
    ['Columbia University', 'Ph.D. student', 'New York, NY', 2013, 2018, 'Probability theory.'],
  ]),
  p('al-rachel', 'Rachel', 'Goldberg', 2009, 'B.A.', 'English', 'Los Angeles, CA', 'Writing, Editing, Publishing, Screenwriting', false, [
    ['Paper Lantern Films', 'Story Editor', 'Los Angeles, CA', 2015, null, 'Develops scripts for animated features.'],
    ['Harrow Books', 'Assistant Editor', 'New York, NY', 2009, 2015, 'Edited fiction.'],
  ]),
  p('al-tomas', 'Tomas', 'Silva', 2021, 'B.Eng.', 'Mechanical Engineering', 'Seattle, WA', 'SolidWorks, Manufacturing, 3D printing', false, [
    ['Tidewater Robotics', 'Manufacturing Engineer', 'Seattle, WA', 2021, null, 'Keeps the robot line running.'],
  ]),
  p('al-aisha', 'Aisha', 'Bello', 2014, 'B.S.', 'Chemistry', 'Philadelphia, PA', 'Pharma, Quality control, Regulatory', false, [
    ['Keystone Pharma', 'Quality Lead', 'Philadelphia, PA', 2017, null, 'Quality systems for vaccine production.'],
    ['Keystone Pharma', 'Chemist', 'Philadelphia, PA', 2014, 2017, 'Lab testing.'],
  ]),
  p('al-ben', 'Ben', 'Nakamura', 2016, 'B.S.', 'Computer Science', 'Austin, TX', 'Go, Distributed systems, Security, Kubernetes', true, [
    ['Ironbark Security', 'Staff Engineer', 'Austin, TX', 2020, null, 'Builds intrusion detection for cloud networks.'],
    ['Cedar Analytics', 'Software Engineer', 'San Francisco, CA', 2016, 2020, 'Data pipelines.'],
  ], 'Security engineer. Happy to review resumes.'),
  p('al-claire', 'Claire', 'Dubois', 2007, 'M.A.', 'Psychology', 'Minneapolis, MN', 'Counseling, Research, Teaching', false, [
    ['Lakeview Family Clinic', 'Clinical Director', 'Minneapolis, MN', 2014, null, 'Leads a team of 20 therapists.'],
  ]),
  p('al-noah', 'Noah', 'Fischer', 2022, 'B.B.A.', 'Business Administration', 'Chicago, IL', 'Sales, CRM, Customer success', false, [
    ['Wayfare Freight', 'Account Executive', 'Chicago, IL', 2022, null, 'Sells freight services to mid size retailers.'],
  ]),
  p('al-lucia', 'Lucia', 'Romero', 2012, 'B.A.', 'Design', 'San Francisco, CA', 'Brand design, Typography, Creative direction', true, [
    ['Lumen Studio', 'Creative Director', 'San Francisco, CA', 2019, null, 'Leads brand work for the studio and its clients.'],
    ['Fernhill Agency', 'Senior Designer', 'Portland, OR', 2012, 2019, 'Brand identity for nonprofits.'],
  ]),
  p('al-samuel', 'Samuel', 'Osei', 2019, 'B.Eng.', 'Electrical Engineering', 'Denver, CO', 'Power systems, MATLAB, Grid planning', false, [
    ['Front Range Power', 'Grid Engineer', 'Denver, CO', 2019, null, 'Plans substation upgrades.'],
  ]),
  p('al-yara', 'Yara', 'Haddad', 2023, 'B.S.', 'Data Science', 'Seattle, WA', 'Python, Machine learning, SQL', false, [
    ['Cedar Analytics', 'Data Scientist', 'Seattle, WA', 2023, null, 'Forecasting models for retail clients.'],
  ]),
  p('al-peter', 'Peter', 'Novak', 2003, 'B.S.', 'Mathematics', 'Alder Bay, OR', 'Teaching, Curriculum, Statistics', true, [
    ['Alder Bay High School', 'Math Teacher', 'Alder Bay, OR', 2006, null, 'Teaches statistics and runs the robotics club.'],
  ], 'Math teacher in town. I send Alder Bay a few students every year.'),
  p('al-ines', 'Ines', 'Moreau', 2024, 'B.A.', 'Economics', 'New York, NY', 'Excel, Financial modeling, Research', false, [
    ['Meridian Quant', 'Analyst', 'New York, NY', 2024, null, 'Research analyst on the rates desk.'],
  ]),
  p('al-jordan', 'Jordan', 'Lee', 2025, 'B.S.', 'Computer Science', 'Portland, OR', 'Java, Spring Boot, React, SQL', false, [
    ['Pinecrest Software', 'Software Engineer', 'Portland, OR', 2025, null, 'First job out of Alder Bay, on the permits team.'],
  ]),
  p('al-fatima', 'Fatima', 'Zahra', 2010, 'B.Eng.', 'Civil Engineering', 'Toronto, ON', 'Transit planning, Urban design', false, [
    ['Metrolinx', 'Senior Planner', 'Toronto, ON', 2015, null, 'Plans new light rail lines.'],
  ]),
  p('al-george', 'George', 'Abbott', 1999, 'B.B.A.', 'Business Administration', 'Alder Bay, OR', 'Small business, Real estate, Community', true, [
    ['Abbott Hardware', 'Owner', 'Alder Bay, OR', 2004, null, 'Third generation owner of the hardware store on Main Street.'],
  ], 'Class of 1999. Main Street for life.'),
  p('al-chen', 'Wei', 'Chen', 2006, 'Ph.D.', 'Chemistry', 'Boston, MA', 'Materials science, Batteries, Research leadership', true, [
    ['Northwind Bio', 'Director of Research', 'Boston, MA', 2018, null, 'Leads a 30 person research group.'],
    ['MIT', 'Postdoctoral Fellow', 'Cambridge, MA', 2006, 2010, 'Battery chemistry.'],
  ]),
];

// New sign ups waiting for an admin.
export const PENDING: SeedPerson[] = [
  { ...p('al-new-ava', 'Ava', 'Thompson', 2015, 'B.S.', 'Psychology', 'Chicago, IL', 'HR, Recruiting, Training', false, [['Wayfare Freight', 'Recruiting Lead', 'Chicago, IL', 2019, null, 'Hires drivers and office staff.']]), status: 'pending' },
  { ...p('al-new-ryan', 'Ryan', 'Patel', 2020, 'B.Eng.', 'Mechanical Engineering', 'Detroit, MI', 'Automotive, CAD', false, [['Kestrel Motors', 'Design Engineer', 'Detroit, MI', 2020, null, 'Seats and interiors.']]), status: 'pending' },
  { ...p('al-new-zoe', 'Zoe', 'Martin', 2011, 'B.A.', 'English', 'Austin, TX', 'Content strategy, Editing', false, []), status: 'pending' },
  { ...p('al-new-luke', 'Luke', 'Grant', 2009, 'B.S.', 'Biology', 'Unknown', '', false, []), status: 'rejected', note: 'We could not find Luke Grant in the class of 2009 records. Please check your graduation year.' },
];

export const STUDENTS: SeedPerson[] = [
  { ...p('demo-student', 'Nia', 'Okafor', 2027, 'B.S.', 'Computer Science', 'Alder Bay, OR', 'Python, React, Data structures', false, [['Alder Bay IT Help Desk', 'Student Technician', 'Alder Bay, OR', 2024, null, 'Fixes laptops and runs the printer queue.']],
    'Junior in computer science. Looking for a summer internship.', 'I want to work on software for hospitals or schools. Robotics club member, tutor for intro programming.'), role: 'student' },
  { ...p('st-leo', 'Leo', 'Martinez', 2028, 'B.Eng.', 'Mechanical Engineering', 'Alder Bay, OR', 'SolidWorks, Robotics', false, [], 'Junior. Robotics club captain.'), role: 'student' },
  { ...p('st-amara', 'Amara', 'Nwosu', 2028, 'B.S.', 'Biology', 'Alder Bay, OR', 'Lab work, Research', false, [], 'Sophomore interested in medicine.'), role: 'student' },
  { ...p('st-kai', 'Kai', 'Andersen', 2027, 'B.B.A.', 'Business Administration', 'Alder Bay, OR', 'Marketing, Excel', false, [], 'Senior looking for marketing roles.'), role: 'student' },
  { ...p('st-rosa', 'Rosa', 'Delgado', 2029, 'B.A.', 'Design', 'Alder Bay, OR', 'Illustration, Figma', false, [], 'First year design student.'), role: 'student' },
];

export type SeedEvent = { id: string; title: string; kind: EventKind; days: number; hour: number; hours: number; location: string; capacity: number; description: string; going: string[]; cancelled?: boolean };
export const EVENTS: SeedEvent[] = [
  { id: 'ev-reunion-2016', title: 'Class of 2016 ten year reunion', kind: 'reunion', days: 12, hour: 18, hours: 4, location: 'Hollis Hall, Alder Bay campus', capacity: 120,
    description: 'Ten years already. Join classmates for dinner in Hollis Hall, a walk through the new library and a toast on the quad. Partners and kids welcome.', going: ['al-sofia', 'al-ben', 'al-liam'] },
  { id: 'ev-career-fair', title: 'Winter career fair', kind: 'career', days: 5, hour: 16, hours: 4, location: 'Student Union ballroom', capacity: 40,
    description: 'Alumni from 25 companies meet students for internships and first jobs. Bring a printed resume. Alumni hosts get a table, lunch and a parking pass.', going: ['al-priya', 'al-ethan', 'al-omar', 'demo-alumnus', 'st-leo', 'st-kai'] },
  { id: 'ev-seattle-night', title: 'Seattle alumni night', kind: 'networking', days: 19, hour: 2, hours: 3, location: 'Pier 57 Taproom, Seattle', capacity: 8,
    description: 'Drinks and snacks with Alder Bay folks in Seattle. Small room, so please only say yes if you can come.', going: ['demo-alumnus', 'al-ethan', 'al-tomas', 'al-yara', 'al-priya', 'al-hana', 'al-lucia', 'al-ben'] },
  { id: 'ev-ml-talk', title: 'How machine learning gets built at work', kind: 'online', days: 8, hour: 1, hours: 1, location: 'The link is shared with people who are going.', capacity: 300,
    description: 'Priya Raman (class of 2012) walks through how her team takes a model from notebook to production, then answers questions from students.', going: ['al-emily', 'al-yara', 'st-kai'] },
  { id: 'ev-founders', title: 'Founders panel: starting something after college', kind: 'talk', days: 26, hour: 23, hours: 2, location: 'Gaines Auditorium', capacity: 200,
    description: 'James Whitaker, Grace Adeyemi and George Abbott talk about starting companies, small and large, and what they wish they knew at 22.', going: ['al-james', 'al-grace', 'al-george', 'st-kai'] },
  { id: 'ev-homecoming', title: 'Homecoming weekend', kind: 'reunion', days: 54, hour: 17, hours: 6, location: 'Alder Bay campus', capacity: 800,
    description: 'Football, the alumni tent, campus tours and the bonfire on Friday night. Every class welcome.', going: ['al-peter', 'al-george'] },
  { id: 'ev-portfolio', title: 'Design portfolio reviews', kind: 'career', days: -9, hour: 17, hours: 3, location: 'Arts building, room 204', capacity: 30,
    description: 'Design alumni review student portfolios one on one.', going: ['al-hana', 'al-lucia', 'st-rosa', 'demo-student'] },
  { id: 'ev-spring-gala', title: 'Scholarship gala', kind: 'networking', days: -40, hour: 1, hours: 4, location: 'Bayview Hotel', capacity: 250,
    description: 'The yearly dinner that funds student scholarships.', going: ['al-james', 'al-grace', 'al-david', 'demo-alumnus'] },
  { id: 'ev-boston', title: 'Boston alumni brunch', kind: 'networking', days: 33, hour: 15, hours: 2, location: 'Harbor Kitchen, Boston', capacity: 40,
    description: 'Brunch for Alder Bay alumni in Boston.', going: [], cancelled: true },
];

export type SeedJob = { id: string; poster: string; title: string; company: string; city: string; remote: boolean; kind: JobKind; days: number; description: string; url: string | null; status?: 'open' | 'closed' };
export const JOBS: SeedJob[] = [
  { id: 'job-tw-intern', poster: 'demo-alumnus', title: 'Mechanical engineering intern, summer', company: 'Tidewater Robotics', city: 'Seattle, WA', remote: false, kind: 'internship', days: 3,
    description: 'Twelve weeks on the gripper team. You will design, print and test parts that go on real robots. We pay well, cover housing, and every intern ships something. Junior or senior standing in mechanical engineering.', url: 'https://example.com/tidewater/intern' },
  { id: 'job-tw-test', poster: 'demo-alumnus', title: 'Hardware test engineer', company: 'Tidewater Robotics', city: 'Seattle, WA', remote: false, kind: 'full_time', days: 21,
    description: 'Build test rigs and run reliability tests for warehouse robots. Two or more years in hardware testing, comfortable with Python for test scripts.', url: null, status: 'closed' },
  { id: 'job-cedar-de', poster: 'al-priya', title: 'Data engineer, new grad', company: 'Cedar Analytics', city: 'San Francisco, CA', remote: true, kind: 'full_time', days: 2,
    description: 'Join the data platform team. You will build pipelines in Python and SQL that thousands of analysts use every day. New grads welcome, we train you. Remote within the US.', url: 'https://example.com/cedar/data-engineer' },
  { id: 'job-cedar-intern', poster: 'al-priya', title: 'Software engineering intern', company: 'Cedar Analytics', city: 'San Francisco, CA', remote: false, kind: 'internship', days: 9,
    description: 'Summer internship for juniors in computer science or data science. Pair with a mentor, ship a real feature, present to the company at the end.', url: 'https://example.com/cedar/intern' },
  { id: 'job-lumen-fe', poster: 'al-ethan', title: 'Frontend engineer', company: 'Lumen Studio', city: 'Seattle, WA', remote: true, kind: 'full_time', days: 6,
    description: 'React and TypeScript on design tools used by small agencies. We care a lot about accessibility. One or more years of experience.', url: 'https://example.com/lumen/frontend' },
  { id: 'job-bluepoint', poster: 'al-omar', title: 'Embedded firmware engineer', company: 'Bluepoint Energy', city: 'Austin, TX', remote: false, kind: 'full_time', days: 14,
    description: 'Write C firmware for home solar inverters. Strong C, some experience with microcontrollers, and curiosity about power electronics.', url: 'https://example.com/bluepoint/firmware' },
  { id: 'job-brightline', poster: 'al-grace', title: 'Marketing coordinator', company: 'Brightline Media', city: 'New York, NY', remote: false, kind: 'full_time', days: 4,
    description: 'Help launch new shows across social, email and events. Great first job for business or English majors who love TV.', url: 'https://example.com/brightline/coordinator' },
  { id: 'job-cascade', poster: 'al-maya', title: 'Field research assistant', company: 'Cascade Conservation Trust', city: 'Portland, OR', remote: false, kind: 'part_time', days: 11,
    description: 'Twenty hours a week collecting river data around Portland. Driver license needed. Perfect for environmental science students.', url: null },
  { id: 'job-northwind', poster: 'al-sofia', title: 'Research associate', company: 'Northwind Bio', city: 'Boston, MA', remote: false, kind: 'full_time', days: 17,
    description: 'Lab role on the gene therapy team. Biology or chemistry degree and some lab experience. A good step before grad school.', url: 'https://example.com/northwind/ra' },
  { id: 'job-pinecrest-ux', poster: 'al-hana', title: 'UX design contractor', company: 'Pinecrest Software', city: 'Portland, OR', remote: true, kind: 'contract', days: 25,
    description: 'Six month contract on permit forms for city governments. Show us a portfolio with research and real outcomes.', url: 'https://example.com/pinecrest/ux' },
];

// A wider class list so the directory and the class wall feel like a real college.
const FIRST = ['Adam', 'Bianca', 'Carlos', 'Dana', 'Elijah', 'Farah', 'Gabriel', 'Holly', 'Isaac', 'Jasmine', 'Kevin', 'Lena', 'Mateo', 'Nora', 'Oscar', 'Paige', 'Quinn', 'Rohan', 'Sara', 'Theo',
  'Uma', 'Victor', 'Wendy', 'Xavier', 'Yusuf', 'Zara', 'Andre', 'Brooke', 'Caleb', 'Diana', 'Evan', 'Fiona', 'Grant', 'Hailey', 'Ivan'];
const LAST = ['Abrams', 'Baker', 'Castillo', 'Dawson', 'Ellis', 'Ferreira', 'Gupta', 'Hughes', 'Ibrahim', 'Jensen', 'Kim', 'Lopez', 'Morgan', 'Nguyen', 'Owens', 'Price', 'Quinlan', 'Reyes',
  'Schmidt', 'Turner', 'Usman', 'Vargas', 'Walsh', 'Yamada', 'Zhang', 'Bishop', 'Coleman', 'Duarte', 'Foster', 'Greene', 'Hale', 'Iyer', 'Kaur', 'Lund', 'Mendes'];
const TRACKS: [degree: string, major: string, skills: string, jobs: [string, string, string][]][] = [
  ['B.S.', 'Computer Science', 'JavaScript, Python, SQL, Cloud', [['Cedar Analytics', 'Software Engineer', 'San Francisco, CA'], ['Pinecrest Software', 'Backend Engineer', 'Portland, OR'], ['Ironbark Security', 'Security Analyst', 'Austin, TX'], ['Lumen Studio', 'Full Stack Developer', 'Seattle, WA']]],
  ['B.Eng.', 'Mechanical Engineering', 'CAD, Manufacturing, Testing', [['Kestrel Motors', 'Mechanical Engineer', 'Detroit, MI'], ['Tidewater Robotics', 'Test Engineer', 'Seattle, WA'], ['Summit Infrastructure', 'Design Engineer', 'Denver, CO']]],
  ['B.B.A.', 'Business Administration', 'Sales, Operations, Excel', [['Wayfare Freight', 'Operations Manager', 'Chicago, IL'], ['Brightline Media', 'Product Marketing Manager', 'New York, NY'], ['Granite Trust Bank', 'Relationship Manager', 'Chicago, IL']]],
  ['B.S.', 'Biology', 'Lab research, Data analysis', [['Northwind Bio', 'Lab Manager', 'Boston, MA'], ['Keystone Pharma', 'Clinical Research Associate', 'Philadelphia, PA'], ['Lakeview Family Clinic', 'Physician Assistant', 'Minneapolis, MN']]],
  ['B.A.', 'Economics', 'Financial modeling, Research, Writing', [['Meridian Quant', 'Research Analyst', 'New York, NY'], ['Federal Reserve Board', 'Research Assistant', 'Washington, DC'], ['Harbor and Finch Capital', 'Associate', 'Chicago, IL']]],
  ['B.A.', 'Design', 'Figma, Branding, Illustration', [['Fernhill Agency', 'Art Director', 'Portland, OR'], ['Lumen Studio', 'Product Designer', 'San Francisco, CA']]],
  ['B.S.', 'Environmental Science', 'GIS, Field work, Policy', [['Cascade Conservation Trust', 'Field Scientist', 'Portland, OR'], ['Bluepoint Energy', 'Sustainability Analyst', 'Austin, TX']]],
  ['B.Eng.', 'Electrical Engineering', 'Circuits, Embedded C, Power', [['Front Range Power', 'Electrical Engineer', 'Denver, CO'], ['Bluepoint Energy', 'Hardware Engineer', 'Austin, TX']]],
  ['B.S.', 'Data Science', 'Python, Statistics, Dashboards', [['Cedar Analytics', 'Analytics Engineer', 'Seattle, WA'], ['Granite Trust Bank', 'Data Scientist', 'Chicago, IL']]],
  ['B.A.', 'Psychology', 'Research, Counseling, HR', [['Lakeview Family Clinic', 'Counselor', 'Minneapolis, MN'], ['Wayfare Freight', 'People Partner', 'Chicago, IL']]],
];

export const CLASS_LIST: SeedPerson[] = Array.from({ length: 84 }, (_, i) => {
  const first = FIRST[i % FIRST.length], last = LAST[(i * 13 + 3 + Math.floor(i / FIRST.length)) % LAST.length];
  const [degree, major, skills, jobs] = TRACKS[(i * 3 + 1) % TRACKS.length];
  const year = 1998 + ((i * 11) % 28);
  const [company, title, city] = jobs[i % jobs.length];
  const start = Math.min(2025, year + 1 + (i % 6));
  const history: Job[] = [[company, title, city, start, null, null]];
  if (start - year > 3) { const [c2, t2, city2] = jobs[(i + 1) % jobs.length]; if (c2 !== company) history.push([c2, `Junior ${t2.toLowerCase()}`, city2, year, start, null]); }
  return p(`al-x${i + 1}`, first, last, year, degree, major, city, skills, i % 5 === 0, history);
});
