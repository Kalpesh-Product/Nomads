import { useMemo, useState } from "react";
import {
  FiBookOpen,
  FiCheck,
  FiSave,
  FiSend,
  FiShield,
} from "react-icons/fi";

const sections = [
  { id: "identity", label: "Applicant & passport" },
  { id: "travel", label: "Travel details" },
  { id: "documents", label: "Documents & consent" },
];

const toDateInput = (value) => {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
};

const initialDraft = (application) => ({
  applicantSnapshot: {
    fullName: application?.applicantSnapshot?.fullName || "",
    dateOfBirth: toDateInput(application?.applicantSnapshot?.dateOfBirth),
    nationality: application?.applicantSnapshot?.nationality || "",
    gender: application?.applicantSnapshot?.gender || "",
    countryOfResidence: application?.applicantSnapshot?.countryOfResidence || "",
  },
  passport: {
    number: application?.passport?.number || "",
    issuingCountry: application?.passport?.issuingCountry || "",
    placeOfIssue: application?.passport?.placeOfIssue || "",
    issueDate: toDateInput(application?.passport?.issueDate),
    expiryDate: toDateInput(application?.passport?.expiryDate),
  },
  travelPlan: {
    purposeOfTravel: application?.travelPlan?.purposeOfTravel || "",
    intendedArrival: toDateInput(application?.travelPlan?.intendedArrival),
    intendedDeparture: toDateInput(application?.travelPlan?.intendedDeparture),
    entriesRequested: application?.travelPlan?.entriesRequested || "not_set",
    destinationAddress: application?.travelPlan?.destinationAddress || "",
    fundingSource: application?.travelPlan?.fundingSource || "",
    sponsorName: application?.travelPlan?.sponsorName || "",
  },
  clientIntake: {
    informationConfirmed: Boolean(application?.clientIntake?.informationConfirmed),
    consentToProcess: Boolean(application?.clientIntake?.consentToProcess),
    representationAuthorized: Boolean(application?.clientIntake?.representationAuthorized),
  },
});

const fieldClass = "mt-2 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none transition focus:border-primary-blue focus:ring-2 focus:ring-blue-100";
const labelClass = "text-xs font-semibold text-slate-600";

const VisaClientIntakeForm = ({ application, saving, submitting, onSave, onSubmit }) => {
  const [activeSection, setActiveSection] = useState("identity");
  const [draft, setDraft] = useState(() => initialDraft(application));
  const requiredDocuments = useMemo(
    () => (application?.documentChecklist || []).filter((document) => document.required),
    [application?.documentChecklist],
  );

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="border-b border-sky-100 bg-[#EDF8FF] p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2"><h2 className="text-xl font-semibold text-slate-950">{application?.applicantSnapshot?.fullName || `Traveller ${application?.applicantIndex || ""}`}</h2><span className="text-xs font-medium text-slate-500">{application?.applicationRef}</span></div>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600">Complete the details exactly as they appear on this traveller’s passport. You can save and return before submitting.</p>
          </div>
          {application?.clientIntake?.status === "changes_requested" ? <span className="inline-flex self-start rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">Changes requested</span> : null}
        </div>
      </div>

      <div className="border-b border-slate-100 px-3 sm:px-5"><div className="flex gap-1 overflow-x-auto py-2" role="tablist" aria-label="Visa application details">{sections.map(({ id, label }) => <button key={id} type="button" role="tab" aria-selected={activeSection === id} onClick={() => setActiveSection(id)} className={`inline-flex min-h-10 shrink-0 items-center rounded-xl px-3 text-sm font-medium transition ${activeSection === id ? "bg-blue-50 text-primary-blue" : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"}`}>{label}</button>)}</div></div>

      <div className="p-5 sm:p-6">
        {activeSection === "identity" ? <div className="space-y-6">
          <div><h3 className="text-base font-semibold text-slate-900">Applicant identity</h3><p className="mt-1 text-sm text-slate-500">Use the spelling and personal details shown on the passport.</p></div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className={labelClass}>Full name *<input value={draft.applicantSnapshot.fullName} onChange={(event) => setDraft({ ...draft, applicantSnapshot: { ...draft.applicantSnapshot, fullName: event.target.value } })} className={fieldClass} /></label>
            <label className={labelClass}>Date of birth *<input type="date" value={draft.applicantSnapshot.dateOfBirth} onChange={(event) => setDraft({ ...draft, applicantSnapshot: { ...draft.applicantSnapshot, dateOfBirth: event.target.value } })} className={fieldClass} /></label>
            <label className={labelClass}>Nationality *<input value={draft.applicantSnapshot.nationality} onChange={(event) => setDraft({ ...draft, applicantSnapshot: { ...draft.applicantSnapshot, nationality: event.target.value } })} className={fieldClass} /></label>
            <label className={labelClass}>Gender / sex on passport<input value={draft.applicantSnapshot.gender} onChange={(event) => setDraft({ ...draft, applicantSnapshot: { ...draft.applicantSnapshot, gender: event.target.value } })} className={fieldClass} /></label>
            <label className={labelClass}>Country of residence *<input value={draft.applicantSnapshot.countryOfResidence} onChange={(event) => setDraft({ ...draft, applicantSnapshot: { ...draft.applicantSnapshot, countryOfResidence: event.target.value } })} className={fieldClass} /></label>
          </div>
          <div className="border-t border-slate-100 pt-6"><div><h3 className="text-base font-semibold text-slate-900">Passport</h3><p className="mt-1 text-sm text-slate-500">Check every value before continuing; incorrect passport data can delay the application.</p></div><div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className={labelClass}>Passport number *<input value={draft.passport.number} onChange={(event) => setDraft({ ...draft, passport: { ...draft.passport, number: event.target.value } })} className={fieldClass} /></label>
            <label className={labelClass}>Issuing country *<input value={draft.passport.issuingCountry} onChange={(event) => setDraft({ ...draft, passport: { ...draft.passport, issuingCountry: event.target.value } })} className={fieldClass} /></label>
            <label className={labelClass}>Place of issue<input value={draft.passport.placeOfIssue} onChange={(event) => setDraft({ ...draft, passport: { ...draft.passport, placeOfIssue: event.target.value } })} className={fieldClass} /></label>
            <label className={labelClass}>Issue date *<input type="date" value={draft.passport.issueDate} onChange={(event) => setDraft({ ...draft, passport: { ...draft.passport, issueDate: event.target.value } })} className={fieldClass} /></label>
            <label className={labelClass}>Expiry date *<input type="date" value={draft.passport.expiryDate} onChange={(event) => setDraft({ ...draft, passport: { ...draft.passport, expiryDate: event.target.value } })} className={fieldClass} /></label>
          </div></div>
        </div> : null}

        {activeSection === "travel" ? <div className="space-y-6">
          <div><h3 className="text-base font-semibold text-slate-900">Travel plan</h3><p className="mt-1 text-sm text-slate-500">These details should match the itinerary and supporting evidence provided later.</p></div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className={`${labelClass} sm:col-span-2 lg:col-span-3`}>Purpose of travel *<textarea value={draft.travelPlan.purposeOfTravel} onChange={(event) => setDraft({ ...draft, travelPlan: { ...draft.travelPlan, purposeOfTravel: event.target.value } })} className={`${fieldClass} min-h-24 py-3`} placeholder="Explain the main reason for this trip." /></label>
            <label className={labelClass}>Intended arrival *<input type="date" value={draft.travelPlan.intendedArrival} onChange={(event) => setDraft({ ...draft, travelPlan: { ...draft.travelPlan, intendedArrival: event.target.value } })} className={fieldClass} /></label>
            <label className={labelClass}>Intended departure *<input type="date" value={draft.travelPlan.intendedDeparture} onChange={(event) => setDraft({ ...draft, travelPlan: { ...draft.travelPlan, intendedDeparture: event.target.value } })} className={fieldClass} /></label>
            <label className={labelClass}>Entries requested<select value={draft.travelPlan.entriesRequested} onChange={(event) => setDraft({ ...draft, travelPlan: { ...draft.travelPlan, entriesRequested: event.target.value } })} className={fieldClass}><option value="not_set">Not sure</option><option value="single">Single entry</option><option value="multiple">Multiple entry</option><option value="transit">Transit</option></select></label>
            <label className={labelClass}>Funding source *<input value={draft.travelPlan.fundingSource} onChange={(event) => setDraft({ ...draft, travelPlan: { ...draft.travelPlan, fundingSource: event.target.value } })} className={fieldClass} placeholder="Self-funded, employer, sponsor..." /></label>
            <label className={labelClass}>Sponsor name<input value={draft.travelPlan.sponsorName} onChange={(event) => setDraft({ ...draft, travelPlan: { ...draft.travelPlan, sponsorName: event.target.value } })} className={fieldClass} /></label>
            <label className={`${labelClass} sm:col-span-2`}>Address during the trip<input value={draft.travelPlan.destinationAddress} onChange={(event) => setDraft({ ...draft, travelPlan: { ...draft.travelPlan, destinationAddress: event.target.value } })} className={fieldClass} /></label>
          </div>
        </div> : null}

        {activeSection === "documents" ? <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(280px,0.7fr)]">
          <div><div className="flex items-start gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-primary-blue"><FiBookOpen aria-hidden="true" /></span><div><h3 className="text-base font-semibold text-slate-900">Expected documents</h3><p className="mt-1 text-sm leading-6 text-slate-500">This starter list helps you prepare. Your Visa Support partner will confirm the final destination-specific requirements and request secure uploads.</p></div></div><div className="mt-5 divide-y divide-slate-100 rounded-xl border border-slate-200">{(application?.documentChecklist || []).map((document) => <div key={document.key || document._id} className="flex items-start justify-between gap-4 px-4 py-3"><div className="min-w-0"><p className="text-sm font-medium text-slate-800">{document.name}</p><p className="mt-0.5 text-xs text-slate-400">{document.category}</p>{document.note ? <p className="mt-1 text-xs leading-5 text-amber-700">{document.note}</p> : null}</div><span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${document.required ? "bg-blue-50 text-primary-blue" : "bg-slate-100 text-slate-500"}`}>{document.required ? "Required" : "If applicable"}</span></div>)}</div>{!application?.documentChecklist?.length ? <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">Your partner is preparing the document checklist.</p> : null}</div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-5"><div className="flex items-center gap-2"><FiShield className="text-primary-blue" aria-hidden="true" /><h3 className="text-base font-semibold text-slate-900">Confirm before submitting</h3></div><p className="mt-2 text-sm leading-6 text-slate-500">You remain responsible for the accuracy of the information. Authorization allows the partner to prepare and assist; government rules may still require your own submission, signature, biometrics or interview.</p><div className="mt-5 space-y-4">
            <label className="flex items-start gap-3 text-sm leading-6 text-slate-700"><input type="checkbox" checked={draft.clientIntake.informationConfirmed} onChange={(event) => setDraft({ ...draft, clientIntake: { ...draft.clientIntake, informationConfirmed: event.target.checked } })} className="mt-1 h-4 w-4 rounded border-slate-300 text-primary-blue" /><span>I confirm these details are complete and accurate.</span></label>
            <label className="flex items-start gap-3 text-sm leading-6 text-slate-700"><input type="checkbox" checked={draft.clientIntake.consentToProcess} onChange={(event) => setDraft({ ...draft, clientIntake: { ...draft.clientIntake, consentToProcess: event.target.checked } })} className="mt-1 h-4 w-4 rounded border-slate-300 text-primary-blue" /><span>I consent to WONO and the selected partner processing this information for my Visa Support service.</span></label>
            <label className="flex items-start gap-3 text-sm leading-6 text-slate-700"><input type="checkbox" checked={draft.clientIntake.representationAuthorized} onChange={(event) => setDraft({ ...draft, clientIntake: { ...draft.clientIntake, representationAuthorized: event.target.checked } })} className="mt-1 h-4 w-4 rounded border-slate-300 text-primary-blue" /><span>I authorize the partner to prepare or submit on my behalf where legally permitted. Optional until confirmed with the partner.</span></label>
          </div></div>
        </div> : null}
      </div>

      <div className="flex flex-col gap-3 border-t border-slate-100 bg-slate-50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p className="text-xs leading-5 text-slate-500">{requiredDocuments.length} starter document{requiredDocuments.length === 1 ? "" : "s"} currently marked required.</p>
        <div className="flex flex-col gap-2 sm:flex-row"><button type="button" disabled={saving || submitting} onClick={() => void onSave(draft)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-primary-blue bg-white px-5 text-sm font-semibold text-primary-blue transition hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-blue disabled:opacity-50"><FiSave aria-hidden="true" /> {saving ? "Saving..." : "Save Draft"}</button><button type="button" disabled={saving || submitting} onClick={() => void onSubmit(draft)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary-blue px-6 text-sm font-semibold text-white transition hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-blue disabled:opacity-50"><FiSend aria-hidden="true" /> {submitting ? "Submitting..." : "Submit to Partner"}</button></div>
      </div>
    </section>
  );
};

export const VisaClientIntakeSubmitted = ({ application }) => <div className="flex flex-col gap-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"><div className="flex items-start gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-emerald-600"><FiCheck aria-hidden="true" /></span><div><h3 className="text-base font-semibold text-emerald-900">{application?.applicantSnapshot?.fullName || application?.applicationRef} submitted</h3><p className="mt-1 text-sm leading-6 text-emerald-800/80">Your Visa Support partner is reviewing the application details and will confirm the final document requirements.</p></div></div><span className="shrink-0 text-xs font-semibold text-emerald-700">Partner review</span></div>;

export default VisaClientIntakeForm;
