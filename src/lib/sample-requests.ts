import { SampleRequest } from "@/types/briefready";

export const SAMPLE_REQUESTS: SampleRequest[] = [
  {
    id: "saas-onboarding",
    title: "SaaS Onboarding Redesign",
    subtitle: "Web app · Mixed confirmed, unclear & missing scope",
    tag: "Enterprise SaaS",
    language: "en",
    projectName: "Northstar CRM Onboarding Redesign",
    text: `Hi team, we want to redesign our customer onboarding flow inside the Northstar web app before our Q2 enterprise push. Right now, new managers drop off during workspace setup.

We definitely need a 4-step guided onboarding wizard, role-based checklists for Admin and Sales Rep users, and SSO login support via Google Workspace. We also want HubSpot CRM sync so newly created orgs appear in our CS team's pipeline automatically.

Please note we are NOT redesigning the billing portal or mobile app in this phase.

For timeline, we'd love to launch in about 6 to 8 weeks, maybe sooner if design sign-off goes fast. We haven't locked down the exact budget yet, though leadership mentioned something reasonable around $25k–$35k depending on scope. We'll share our updated Figma brand kit and sample copy sometime next week.

Oh, and the analytics team needs conversion events tracked so we can measure activation — we can finalize exact KPI names later. Let us know what else you need to kick off!`,
    sampleReply: `Thanks for the sharp questions! Here are our answers:

1. Budget: Leadership actually capped Phase 1 at $20,000 fixed, so we need to trim scope if needed.
2. Timeline: Because of our board meeting, we must launch strictly within 4 weeks instead of 6–8 weeks.
3. SSO: Google Workspace SSO is confirmed for Phase 1. Okta/SAML can move to Phase 2.
4. Mobile app: Actually, our VP asked if we can include responsive mobile onboarding screens too (not just desktop web).
5. Analytics: Please track Step 1–4 completion and Time-to-First-Lead in PostHog.
6. Brand kit: Attached final Figma tokens link today and copy deck will be owned by our marketing lead (Maya).`,
  },
  {
    id: "bakery-hinglish",
    title: "D2C Bakery Storefront",
    subtitle: "Hinglish WhatsApp brief · English output + original quotes",
    tag: "Hinglish → EN",
    language: "hinglish",
    projectName: "Crumb & Co. Online Ordering Store",
    text: `Hello bhai, humein apni bakery Crumb & Co. ke liye ek clean online ordering website banwani hai. Abhi sab orders WhatsApp pe aa rahe hain aur kaafi confusion ho raha hai.

Customers ko cakes aur pastries browse karni hai, custom message on cake dalna hai, aur UPI / Razorpay se payment karna hai. Delivery slot selection bhi zaroori hai jaise same-day evening ya next-day morning.

Admin panel chahiye jisme hum daily orders dekh sakein aur sold-out items mark kar sakein. Mobile app abhi nahi chahiye, sirf mobile-friendly website chalegi.

Launch agle mahine tak ho jaye toh best hai, Diwali rush se pehle ready chahiye. Budget approx 1.2 lakh se 1.8 lakh ke beech soch rahe hain, par agar extra features honge toh dekh lenge. Product photos kuch hamare paas hain, baaki shoot karwana padega.`,
    sampleReply: `Hi team, quick update on our bakery site:

1. Budget confirmed hai: final max budget ₹1,50,000 including Razorpay integration.
2. Mobile app: Wait, mera co-founder bol raha hai ki Android app bhi launch ke saath chahiye (sirf website nahi).
3. Delivery zone: Sirf South Delhi and Gurugram ke 10 km radius me delivery hogi.
4. Timeline: Diwali rush ke liye 3 weeks me live karna mandatory hai, delay possible nahi.
5. Product photos: Full shoot booked hai aur 40 high-res photos Friday tak mil jayengi.
6. Refund policy: Same-day custom cakes non-refundable honge.`,
  },
  {
    id: "fintech-portal",
    title: "FinTech Vendor Portal",
    subtitle: "Internal ops tool · Compliance & security gaps",
    tag: "Compliance Heavy",
    language: "en",
    projectName: "Meridian Vendor Approval Portal",
    text: `We need an internal web portal for Meridian Finance so procurement managers can submit, review, and approve vendor onboarding documents. Right now everything sits in email threads and spreadsheets.

Must-have features:
- Vendor submission form with W-9 / GST document upload
- Multi-stage approval workflow (Procurement → Legal → CFO)
- Full audit log showing who approved or rejected each request and when
- Export approved vendor summary as CSV

Security is very important because of financial documents — we assume you'll follow best practices for encryption and compliance. We want it hosted on AWS in our region.

No budget has been formally approved yet pending this scoping call. Target rollout is sometime in Q3. We will send API docs for our ERP later once IT frees up.`,
    sampleReply: `Follow-up after talking with IT and Legal:

1. Compliance: SOC 2 Type II logging and encryption at rest (AES-256) are mandatory, plus data residency strictly in Mumbai (ap-south-1).
2. Hosting: Actually IT decided to host on Azure instead of AWS due to our enterprise agreement.
3. ERP Integration: ERP API docs will be provided; please include bi-directional vendor ID sync in Phase 1.
4. Budget: Finance approved $42,000 for Phase 1.
5. Timeline: Hard go-live date is August 15 ahead of our annual audit.
6. SSO: Azure AD SSO is required for all internal approvers.`,
  },
  {
    id: "fitness-vague",
    title: "Fitness Coaching App",
    subtitle: "Short vague brief · Tests missing-info guardrails",
    tag: "Vague / Early",
    language: "en",
    projectName: "PeakForm Coaching MVP",
    text: `Hey! Looking to build a modern fitness coaching app for personal trainers and their clients. Trainers should be able to assign workout plans and track progress over time. Ideally it feels super fast and premium like top apps on the store. We want to move quickly and launch an MVP as soon as possible. Let me know rough cost and timeline!`,
    sampleReply: `Great questions! Let me clarify:

1. Platform: Start with iOS and Android via React Native (web dashboard later in Phase 2).
2. Core MVP: Workout plan builder, client check-in logs, weekly weight/photo progress tracking, and in-app chat.
3. Payments: Stripe subscriptions at $29/month per trainer after a 14-day trial.
4. Timeline: Target private beta in 10 weeks with 5 partner gyms.
5. Budget: Seed funding allows $30,000–$38,000 for the MVP.
6. Out of scope: No wearable integrations (Apple Watch / Garmin) for v1.`,
  },
];

export const SAMPLE_BY_ID: Record<string, SampleRequest> = Object.fromEntries(
  SAMPLE_REQUESTS.map((s) => [s.id, s])
);
