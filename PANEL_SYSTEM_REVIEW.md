# TuklasRizal: Consolidated System Review, Bug Fixes & Panel-Aligned Specifications

This document compiles all system review findings, bug reports, UI/UX enhancements, role-based access adjustments, and **panel-mandated technical specifications** (from Form I, the Defense Matrix, and Chapters 1–3 of the Manuscript) for **TuklasRizal: An LLM-Based Application for Culture, Arts and Tourism for the Province of Rizal**.

---

## 1. Web Admin / Coordinator Portal (Website)

### Bug Fixes & Error Resolution
* **Google Sign-In / Server Error (Error 400):** Fix the Google authentication request error (`Google server cannot process the request - Error 400`) during sign-in. *(Reported by John Zedrick Rivas)*
* **Automatic Role Assignment on Sign-Up:** Creating a new account via the mobile app (e.g., Google Sign-In) and subsequently logging into the web portal automatically assigns a `"Barangay"` role instead of leaving the account unassigned. New accounts must remain unassigned until verified/approved. *(Reported by Dexter John Restor)*
* **Municipality Access Assignment Not Updating:** Fix the issue where changing a user's access level on the portal side does not reflect on their account, resulting in a persistent *"Your Account has no municipality assigned"* error. *(Reported by John Zedrick Rivas)*
* **Level 2 Upgrade Rejection Revokes Existing Access:** Rejecting a Level 2 privilege upgrade request currently revokes the user's existing Barangay (Level 1) access, forcing them to be re-approved. Rejection must only deny the upgrade while preserving existing Level 1 permissions. *(Reported by Dexter John Restor)*
* **Approved Button Still Visible After Rejection:** After rejecting an application, the `"Approve"` button remains visible next to the record. Rejected applications must lock into a rejected state without an active `"Approve"` action, while allowing the applicant to resubmit if they uploaded the wrong file. *(Reported by Dexter John Restor)*
* **Missing Status Feedback on Rejected Applications:** When an application is approved, the status updates on the applicant's end; however, rejections do not notify or reflect on the applicant's dashboard, leaving them without feedback. *(Reported by Dexter John Restor)*
* **Form Data Clearing on Browser Refresh:** Refreshing the page while filling out the privilege upgrade form clears all entered fields except *Full Legal Name* (and exhibits inconsistent auto-save behavior for *Designation*, *Contact Number*, and *Office Name*). Ensure reliable form state persistence or clear warning prompts. *(Reported by Dexter John Restor)*
* **Data Refreshing / Resetting After File Attachment:** Fix the bug where attaching a file triggers an unintended data refresh that clears or resets form inputs. *(Reported by John Zedrick Rivas)*
* **Browser Refresh Redirects to Dashboard:** Refreshing any inner page automatically redirects the user back to the main Dashboard instead of maintaining the current route/view. *(Reported by John Zedrick Rivas)*
* **Shared Coordinator Reply Drafts in Inquiries:** Reply text boxes in the Coordinator Inquiries section currently display draft/previous inputs typed by other coordinators (e.g., test text like `"who you"`). Isolate reply inputs and drafts per coordinator session/account. *(Reported by Dexter John Restor)*

### Input Validation & UI/UX Fixes
* **Missing Red Highlight on Unfilled Required Fields:** Add red border/text validation highlights when users attempt to submit forms with missing required information. *(Reported by John Zedrick Rivas)*
* **Contact Number Input Validation & Formatting:** Cap the contact number field at **11 digits** and implement automatic spacing/formatting (e.g., `0987 654 3210`). *(Reported by Dexter John Restor)*
* **Unsupported File Upload Validation:** Uploading an invalid/unsupported file format currently fails silently without an error message. Display a clear validation prompt specifying accepted file types (e.g., `PDF`, `JPEG`). *(Reported by Dexter John Restor)*
* **Missing Borders and Dividers in UI:** Add clear borders, lines, and visual separation across UI containers and tables to eliminate layout confusion. *(Reported by John Zedrick Rivas)*
* **Sign-In Page Greeting on First Visit:** Change the `"Welcome Back"` header on the Sign-In page for first-time visitors to an appropriate welcome message. *(Reported by John Zedrick Rivas)*
* **Misaligned Optional Text on LGU Registration:** Fix the alignment of the `"Optional"` label text on the LGU registration form. *(Reported by John Zedrick Rivas)*

### Feature Enhancements & Role Permissions
* **Governor (Tier 4) Global Access:** Update Role-Based Access Control (RBAC) so the **Governor (Tier 4)** automatically has full access to **all 14 Municipalities** across Rizal—without needing to manually select specific Barangays—and inherits all administrative powers of the lower tiers. *(Reported by Lawrence Verdadero)*
* **True Responsive Web Layout:** Make the website fully responsive across desktop, tablet, and mobile viewports by adapting component layouts and navigation dynamically rather than simply shrinking/compressing elements. Verify that all functions work properly on smaller screens. *(Reported by Lawrence Verdadero)*
* **Prevent Duplicate Submissions While Pending:** Once a user submits a request for higher access, disable new form submissions while the request is pending and replace the action button with `"Review Application"` or `"Edit Application"`. *(Reported by Dexter John Restor)*
* **Event Management Search Bar:** Add a search bar in the Event Management module to make finding specific events faster. *(Reported by John Zedrick Rivas)*
* **Event Photo "Remove" Button Redesign:** Improve/replace the `"Remove"` button styling and placement on the event photo uploader in the Create Event modal/page. *(Reported by John Zedrick Rivas)*
* **Show Password Toggle on Sign-In:** Add an eye/visibility toggle icon to reveal or hide the password on the Sign-In screen. *(Reported by John Zedrick Rivas)*
* **Dark Mode Support:** Add a Dark Mode theme toggle for the web interface. *(Reported by John Zedrick Rivas)*

---

## 2. Mobile Application (UI, Content & Branding)

### UI & Profile Updates
* **Remove `"Resident & Tourist"` Title in Profile:** Remove the `"Resident & Tourist"` label/title displayed in the user profile section. *(Reported by Lawrence Verdadero)*
* **Finalize Event Photos:** Replace placeholder/repeated photos currently reused across all events with distinct, finalized event imagery. *(Reported by Lawrence Verdadero)*
* **Tourism Highlights & Coordinator Directory (Matrix & Sprint Spec):** Ensure the app actively showcases local attractions, restaurants, and unique delicacies per municipality, paired with an interactive **Tourism Coordinator Directory & Inquiry** view displaying official contacts, guides, and office locations. *(Cross-checked with Defense Matrix)*

### Branding & Assets
* **Integrate Official TuklasRizal Logos:** Implement the two provided logo assets across the Web Portal and Mobile App:
  1. **Logo with Background:** Use for app icons, splash screens, solid badges, or social/header cards where a framed background is needed.
  2. **Transparent Logo:** Use for navigation bars, headers, overlays, and dark/light mode interfaces where seamless background blending is required. *(Reported by Lawrence Verdadero)*

---

## 3. Core AI, Geofencing & Rule-Based Engine (Form I, Manuscript & Matrix Compliance)

### Geofencing & Location-Based Discovery
* **Municipal Boundary Entry Triggers:** Configure the Geofencing API so that crossing into a Rizal municipality (e.g., *Morong*, *Binangonan*, *Taytay*, *Angono*) automatically triggers relevant local town highlights, active cultural events, and heritage notifications.
* **Point-to-Point Directions Integration:** Connect geofence-triggered alerts and destination cards directly to map routing and commuting instructions (*how to get there*).
* **Privacy & Location Permission Compliance (Chapter 2 & ISO/IEC 25010 Security):** Ensure explicit runtime location permission prompts and secure handling of user location telemetry to satisfy privacy requirements noted in the manuscript.

### Rule-Based Promotion Engine (Anti-Popularity Bias)
* **Fair Visibility for Lesser-Visited Towns & Events:** Implement human-defined rule-based promotion criteria in the backend using the curated Rizal dataset to elevate under-visited municipalities, emerging cultural sites, and smaller local events alongside major landmarks—directly fulfilling the manuscript's goal of mitigating popularity bias.
* **UI Framing Compliance:** Explicitly label and frame this feature in the mobile interface as **"Promote Towns and Events"** (never generic *"Recommendations"*), as mandated by the defense panel.

### LLM & RAG Knowledge Base (Objective 4 Compliance)
* **Llama Model + Supabase `pgvector` Grounding:** Replace legacy ML recommendation logic with the **Llama LLM** backed by **Retrieval-Augmented Generation (RAG)** and semantic search (`pgvector`) over the verified Rizal tourism dataset to prevent factual hallucinations.
* **Dataset Expansion & Web Scraping:**
  * Ingest verified primary data from LGU interviews (**Capitolyo**, **Angono**, **Taytay**, and **Binangonan** tourism offices) alongside literature-backed data for farther municipalities.
  * Scrape and structure comprehensive municipal records—covering **all spots in Taytay** (including smaller/lesser-known attractions, food spots, and cultural hubs), festivals (*who, what, when*), coordinator contact directories, and detailed **point-to-point commuting routes** (e.g., *How to get to Mt. Sembrano*).
* **Objective 4 LLM Test Plan Preparation:** Maintain a structured ground-truth prompt log to evaluate and document LLM response **Accuracy**, **Relevance**, and **Clarity** against the verified Rizal knowledge base.

---

## 4. Form I, Manuscript & Matrix Compliance Audit

### Terminology & Scope Guardrails (Panel Mandates)
* **Strict Terminology Replacement:** Across both the **Web Portal** and **Mobile App** UI, ensure `"admin"` is replaced with `"coordinator"` (or specific titles like `"festival coordinator"` / `"tourism officer"`), `"event organizer"` is replaced with proper official positions, and `"recommendations"` is replaced with `"promote towns and events"`.
* **System Scope Boundaries (No Transactional Features):** Verify that neither the app nor the portal includes out-of-scope features: **no online booking, no payment processing, no ticket reservations, no physical attendance verification, and no real-time public transport tracking**.
* **Title & Branding Consistency:** Ensure `"RZL"` is completely removed everywhere and the official title—**"TuklasRizal: An LLM-Based Application for Culture, Arts and Tourism for the Province of Rizal"**—is reflected consistently.

### Pre-Deployment Validation & Manuscript Sync
* **Diagram & Schema Synchronization:** Any RBAC, UI, or workflow updates made during these bug fixes (such as Tier 4 Governor permissions, removal of `"Resident & Tourist"`, and application rejection states) must be mirrored in the revised **RAD Figure**, **DFDs (Levels 0–2)**, **System Flowchart**, and **Database Schema** (using straight lines).
* **Testing Thresholds & Respondent Targets (78 Total Participants):**
  * **Quality Assurance Testing (QAT):** Must achieve a **90–95% passing rate** across all functional and non-functional test cases (including geofencing triggers, RAG retrieval, RBAC tiers, and form validations) prior to UAT rollout.
  * **ISO/IEC 25010:2023 Evaluation:** Evaluated by **5 IT practitioners** across all 9 updated 2023 characteristics (*functional suitability, performance efficiency, compatibility, interaction capability, reliability, security, maintainability, flexibility, and safety*).
  * **Technology Acceptance Model (TAM):** Evaluated via 5-point Likert scale by **3 LGU tourism representatives** (*Angono, Taytay, Binangonan*) and **at least 5 tourists/residents per municipality across all 14 municipalities** (70 tourist/resident respondents + 3 LGU + 5 IT = **78 total**).

---

## Summary Checklist by Area

| Category                               | Total Items | Key Priority Focus                                                                             |
| :------------------------------------- | :---------: | :--------------------------------------------------------------------------------------------- |
| **Web Portal — Critical Bugs**         |     10      | Auth Error 400, RBAC role/rejection bugs, state/refresh resets, isolated coordinator drafts    |
| **Web Portal — Validation & UI**       |      6      | 11-digit phone formatting, file type error prompts, red field highlights, borders              |
| **Web Portal — Features & RBAC**       |      7      | Tier 4 Governor full provincial access, responsive layout, duplicate submission lock           |
| **Mobile App & Branding**              |      4      | Remove profile title, unique event photos, coordinator directory, background/transparent logos |
| **AI, Geofencing & Rule-Based Engine** |      8      | Municipal boundary triggers, point-to-point routes, RAG/Llama dataset, Objective 4 test plan   |
| **Manuscript & Panel Compliance**      |      5      | Strict terminology ("coordinator", "promote towns and events"), scope boundaries, 90–95% QAT   |

## AI Coding Assistant Guardrails (Mandatory Pre-Execution Protocol)

> **CRITICAL INSTRUCTION FOR AI AGENTS (Cursor, Copilot, Windsurf, Claude Code, etc.):**
> **DO NOT write, edit, delete, or generate any code immediately.** Before making any file modifications, you must first inspect the existing codebase, audit the database/RBAC schema, and output a **complete Implementation & Verification Report** for developer approval.

### Step 1: Mandatory Pre-Generation Codebase & Architecture Audit
Before proposing changes, read and verify the relevant files across the Web Portal (Next.js/React/Web) and Mobile App (Flutter/Dart) to confirm:
1. **Current File & Route Structure:** Identify exact file paths, component names, state management hooks, and API routes affected by each task.
2. **Supabase Auth, Schema & RBAC Policies:** Inspect existing Supabase tables (`users`, `municipalities`, `events`, `event_embeddings`, `categories`, `user_interests`), Row-Level Security (RLS) policies, and tier definitions (Level 1 Barangay through Tier 4 Governor).
3. **Existing AI, RAG & Geofencing Pipelines:** Check how the Llama model, `pgvector` embeddings, rule-based promotion logic, and Geofencing API are currently wired so no working integrations are overwritten.
4. **Terminology & Scope Compliance Check:** Verify where forbidden terms (`"admin"`, `"recommendations"`, `"event organizer"`, `"RZL"`) appear in the UI and confirm no out-of-scope features (booking, payments, ticketing, attendance verification, real-time transport tracking) are introduced.

### Step 2: Output Full Execution Plan & Wait for Explicit Confirmation
Present a structured report covering:
* **Files to Modify / Create:** Exact paths and specific functions/components to be touched.
* **Database & RBAC Impact:** Any schema migrations, RLS policy updates, or role-assignment logic changes (especially ensuring Tier 4 Governor has global access across all 14 municipalities without revoking lower-tier permissions on upgrade rejection).
* **Edge Cases & Regression Risks:** How form state persistence on refresh, file upload validation, isolated coordinator inquiry drafts, and responsive breakpoints will be handled without breaking existing flows.
* **Verification Checklist:** Concrete test steps to confirm each fix works before closing the task.

**Stop after presenting this report and wait for the programmer to review, double-check, and reply `"Approved"` before generating any code.**
