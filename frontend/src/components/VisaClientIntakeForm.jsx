import { useMemo, useState } from "react";
import { City, Country } from "country-state-city";
import { FiAlertCircle, FiBookOpen, FiCheck, FiSave, FiSend, FiShield } from "react-icons/fi";

const sections = [
  { id: "identity", label: "Applicant & passport" },
  { id: "travel", label: "Travel details" },
  { id: "visa", label: "Visa questions" },
  { id: "review", label: "Review & consent" },
];

const travelPurposes = ["Tourism", "Business", "Visit family or friends", "Study", "Work", "Medical treatment", "Transit", "Other"];
const fundingSources = ["Self-funded", "Employer", "Sponsor or family", "Scholarship", "Other"];

const toDateInput = (value) => {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
};

const displayDate = (value) => {
  if (!value) return "Not provided";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};

const isGeneratedApplicantName = (value = "") => /^Applicant\s+\d+$/i.test(value.trim());

const initialDraft = (application) => ({
  applicantSnapshot: {
    fullName: isGeneratedApplicantName(application?.applicantSnapshot?.fullName) ? "" : application?.applicantSnapshot?.fullName || "",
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
  questionnaireAnswers: (application?.questionnaire || []).map((question) => ({ key: question.key, answer: question.answer ?? null })),
  clientIntake: {
    informationConfirmed: Boolean(application?.clientIntake?.informationConfirmed),
    consentToProcess: Boolean(application?.clientIntake?.consentToProcess),
    representationAuthorized: Boolean(application?.clientIntake?.representationAuthorized),
  },
});

const required = (value) => Boolean(String(value || "").trim());

const validateSection = (section, draft) => {
  const errors = {};
  if (section === "identity") {
    if (!required(draft.applicantSnapshot.fullName)) errors.fullName = "Enter the traveller's full name exactly as shown on the passport.";
    if (!draft.applicantSnapshot.dateOfBirth) errors.dateOfBirth = "Select the traveller's date of birth.";
    if (!draft.applicantSnapshot.nationality) errors.nationality = "Select the traveller's nationality.";
    if (!draft.applicantSnapshot.countryOfResidence) errors.countryOfResidence = "Select the traveller's country of residence.";
    if (!required(draft.passport.number)) errors.passportNumber = "Enter the passport number.";
    if (!draft.passport.issuingCountry) errors.issuingCountry = "Select the passport issuing country.";
    if (!draft.passport.issueDate) errors.issueDate = "Select the passport issue date.";
    if (!draft.passport.expiryDate) errors.expiryDate = "Select the passport expiry date.";
    if (draft.passport.issueDate && draft.passport.expiryDate && draft.passport.expiryDate <= draft.passport.issueDate) errors.expiryDate = "Passport expiry must be after the issue date.";
  }
  if (section === "travel") {
    if (!draft.travelPlan.purposeOfTravel) errors.purposeOfTravel = "Select the main purpose of travel.";
    if (!draft.travelPlan.intendedArrival) errors.intendedArrival = "Select the intended arrival date.";
    if (!draft.travelPlan.intendedDeparture) errors.intendedDeparture = "Select the intended departure date.";
    if (draft.travelPlan.intendedArrival && draft.travelPlan.intendedDeparture && draft.travelPlan.intendedDeparture < draft.travelPlan.intendedArrival) errors.intendedDeparture = "Departure must be after arrival.";
    if (draft.travelPlan.entriesRequested === "not_set") errors.entriesRequested = "Select the requested entry type.";
    if (!draft.travelPlan.fundingSource) errors.fundingSource = "Select how the trip will be funded.";
    if (draft.travelPlan.fundingSource === "Sponsor or family" && !required(draft.travelPlan.sponsorName)) errors.sponsorName = "Enter the sponsor's name.";
  }
  if (section === "visa") {
    (draft.questionnaire || []).forEach((question) => {
      const answer = draft.questionnaireAnswers.find((entry) => entry.key === question.key)?.answer;
      const answered = question.type === "boolean" ? typeof answer === "boolean" : Boolean(String(answer ?? "").trim());
      if (question.required && !answered) errors[`question_${question.key}`] = `Answer “${question.label}”.`;
    });
  }
  if (section === "review") {
    if (!draft.clientIntake.informationConfirmed) errors.informationConfirmed = "Confirm that the application details are accurate.";
    if (!draft.clientIntake.consentToProcess) errors.consentToProcess = "Consent is required so WONO and the partner can process the application.";
  }
  return errors;
};

const baseFieldClass = "mt-2 min-h-12 w-full rounded-xl border-[1.5px] border-solid bg-white px-3 text-base text-slate-800 shadow-sm outline-none transition disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 sm:text-sm";
const labelClass = "text-xs font-semibold text-slate-600";
const fieldClass = (error) => `${baseFieldClass} ${error ? "border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-100" : "border-slate-300 hover:border-slate-400 focus:border-primary-blue focus:ring-2 focus:ring-blue-100"}`;
const FieldError = ({ message }) => message ? <span className="mt-1.5 block text-xs font-medium leading-5 text-rose-600">{message}</span> : null;

const CountrySelect = ({ label, value, onChange, countries, error }) => (
  <label className={labelClass}>
    {label} *
    <select value={value} onChange={onChange} className={fieldClass(error)} aria-invalid={Boolean(error)}>
      <option value="">Select country</option>
      {value && !countries.some((country) => country.name === value) ? <option value={value}>{value}</option> : null}
      {countries.map((country) => <option key={country.isoCode} value={country.name}>{country.name}</option>)}
    </select>
    <FieldError message={error} />
  </label>
);

const VisaClientIntakeForm = ({ application, saving, submitting, onSave, onSubmit }) => {
  const hasPendingPartnerQuestion = (application?.questionnaire || []).some((question) => {
    if (question.source !== "partner" || !question.required) return false;
    return question.type === "boolean"
      ? typeof question.answer !== "boolean"
      : !String(question.answer ?? "").trim();
  });
  const [activeSection, setActiveSection] = useState(
    application?.clientIntake?.status === "changes_requested" && hasPendingPartnerQuestion ? "visa" : "identity",
  );
  const [draft, setDraft] = useState(() => ({ ...initialDraft(application), questionnaire: application?.questionnaire || [] }));
  const [errors, setErrors] = useState({});
  const [manualPlaceOfIssue, setManualPlaceOfIssue] = useState(false);
  const countries = useMemo(() => Country.getAllCountries(), []);
  const placeOfIssueOptions = useMemo(() => {
    const issuingCountry = countries.find((country) => country.name === draft.passport.issuingCountry);
    if (!issuingCountry) return [];
    return Array.from(new Set(
      City.getCitiesOfCountry(issuingCountry.isoCode).map((city) => city.name),
    )).sort((first, second) => first.localeCompare(second));
  }, [countries, draft.passport.issuingCountry]);
  const placeOfIssueIsListed = placeOfIssueOptions.includes(draft.passport.placeOfIssue);
  const showManualPlaceOfIssue = manualPlaceOfIssue || Boolean(draft.passport.placeOfIssue && !placeOfIssueIsListed);
  const activeSectionIndex = sections.findIndex((section) => section.id === activeSection);
  const isFirstSection = activeSectionIndex === 0;
  const isLastSection = activeSectionIndex === sections.length - 1;
  const likelyDocuments = useMemo(() => (application?.documentChecklist || []).filter((document) => document.required).slice(0, 6), [application?.documentChecklist]);
  const destination = [application?.destinationCountry, application?.destinationState].filter(Boolean).join(", ") || "Not provided";

  const updateSection = (section, nextValue) => setDraft((current) => ({ ...current, [section]: { ...current[section], ...nextValue } }));
  const updateQuestionAnswer = (key, answer) => setDraft((current) => ({
    ...current,
    questionnaireAnswers: current.questionnaireAnswers.map((entry) => entry.key === key ? { ...entry, answer } : entry),
  }));
  const questionnaireSections = useMemo(() => {
    const grouped = new Map();
    (draft.questionnaire || []).forEach((question) => {
      const section = question.section || "Additional details";
      grouped.set(section, [...(grouped.get(section) || []), question]);
    });
    return Array.from(grouped.entries());
  }, [draft.questionnaire]);
  const validateCurrentSection = () => {
    const nextErrors = validateSection(activeSection, draft);
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };
  const goNext = async () => {
    if (!validateCurrentSection()) return;
    const saved = await onSave(draft, false);
    if (saved === false) return;
    setErrors({});
    setActiveSection(sections[Math.min(activeSectionIndex + 1, sections.length - 1)].id);
  };
  const goPrevious = () => {
    setErrors({});
    setActiveSection(sections[Math.max(activeSectionIndex - 1, 0)].id);
  };
  const submit = async () => {
    for (const section of sections) {
      const sectionErrors = validateSection(section.id, draft);
      if (Object.keys(sectionErrors).length) {
        setActiveSection(section.id);
        setErrors(sectionErrors);
        return;
      }
    }
    setErrors({});
    await onSubmit(draft);
  };
  const errorMessages = Object.values(errors);

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="border-b border-sky-100 bg-[#EDF8FF] p-5 sm:p-6 lg:p-7">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h2 className="break-words text-xl font-semibold text-slate-950">{draft.applicantSnapshot.fullName || `Traveller ${application?.applicantIndex || ""}`}</h2><span className="text-xs font-medium text-slate-500">{application?.applicationRef}</span></div><p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600">Complete the details exactly as they appear on this traveller's passport. Each completed step is saved before you continue.</p></div>
          {application?.clientIntake?.status === "changes_requested" ? <span className="inline-flex self-start rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">Changes requested</span> : null}
        </div>
        <dl className="mt-5 grid gap-x-6 gap-y-4 border-t border-sky-200 pt-5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="min-w-0"><dt className="text-xs text-slate-500">Visa type</dt><dd className="mt-1 truncate text-sm font-semibold text-slate-800">{application?.visaType || "Visa support"}</dd></div>
          <div className="min-w-0"><dt className="text-xs text-slate-500">Destination</dt><dd className="mt-1 break-words text-sm font-semibold text-slate-800">{destination}</dd></div>
          <div className="min-w-0"><dt className="text-xs text-slate-500">Travel date</dt><dd className="mt-1 text-sm font-semibold text-slate-800">{draft.travelPlan.intendedArrival || "Add below"}</dd></div>
          <div className="min-w-0"><dt className="text-xs text-slate-500">Current stage</dt><dd className="mt-1 text-sm font-semibold text-primary-blue">Application details</dd></div>
        </dl>
      </div>

      <div className="border-b border-slate-200 bg-white px-4 py-4 sm:px-6">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4" role="tablist" aria-label="Visa application details">
          {sections.map(({ id, label }, index) => {
            const disabled = index > activeSectionIndex;
            const complete = index < activeSectionIndex;
            return <button key={id} type="button" role="tab" aria-selected={activeSection === id} disabled={disabled} onClick={() => { setErrors({}); setActiveSection(id); }} className={`flex min-h-12 items-center gap-3 rounded-xl border px-3 text-left text-sm font-semibold transition ${activeSection === id ? "border-blue-300 bg-blue-50 text-primary-blue" : complete ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:border-emerald-300" : "cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400"}`}><span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs ${activeSection === id ? "bg-primary-blue text-white" : complete ? "bg-emerald-600 text-white" : "bg-white text-slate-400"}`}>{complete ? <FiCheck aria-hidden="true" /> : index + 1}</span><span>{label}</span></button>;
          })}
        </div>
      </div>

      <div className="p-5 sm:p-6">
        {errorMessages.length ? <div className="mb-6 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4" role="alert" aria-live="polite"><FiAlertCircle className="mt-0.5 shrink-0 text-rose-600" aria-hidden="true" /><div><p className="text-sm font-semibold text-rose-800">Complete the highlighted details before continuing.</p><ul className="mt-2 list-disc space-y-1 pl-4 text-xs leading-5 text-rose-700">{errorMessages.map((message) => <li key={message}>{message}</li>)}</ul></div></div> : null}

        {activeSection === "identity" ? <div className="space-y-6">
          <div><h3 className="text-base font-semibold text-slate-900">Applicant identity</h3><p className="mt-1 text-sm text-slate-500">Some details are prefilled from your original request. Check them against the passport before continuing.</p></div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className={labelClass}>Full name *<input value={draft.applicantSnapshot.fullName} onChange={(event) => updateSection("applicantSnapshot", { fullName: event.target.value })} className={fieldClass(errors.fullName)} aria-invalid={Boolean(errors.fullName)} /><FieldError message={errors.fullName} /></label>
            <label className={labelClass}>Date of birth *<input type="date" max={new Date().toISOString().slice(0, 10)} value={draft.applicantSnapshot.dateOfBirth} onChange={(event) => updateSection("applicantSnapshot", { dateOfBirth: event.target.value })} className={fieldClass(errors.dateOfBirth)} aria-invalid={Boolean(errors.dateOfBirth)} /><FieldError message={errors.dateOfBirth} /></label>
            <CountrySelect label="Nationality" value={draft.applicantSnapshot.nationality} onChange={(event) => updateSection("applicantSnapshot", { nationality: event.target.value })} countries={countries} error={errors.nationality} />
            <label className={labelClass}>Gender / sex on passport<select value={draft.applicantSnapshot.gender} onChange={(event) => updateSection("applicantSnapshot", { gender: event.target.value })} className={fieldClass()}><option value="">Select if shown</option><option value="Female">Female</option><option value="Male">Male</option><option value="X">X / unspecified</option></select></label>
            <CountrySelect label="Country of residence" value={draft.applicantSnapshot.countryOfResidence} onChange={(event) => updateSection("applicantSnapshot", { countryOfResidence: event.target.value })} countries={countries} error={errors.countryOfResidence} />
          </div>
          <div className="border-t border-slate-100 pt-6"><div><h3 className="text-base font-semibold text-slate-900">Passport details</h3><p className="mt-1 text-sm text-slate-500">Enter the current passport that will be used for this application.</p></div><div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className={labelClass}>Passport number *<input value={draft.passport.number} onChange={(event) => updateSection("passport", { number: event.target.value.toUpperCase() })} className={fieldClass(errors.passportNumber)} aria-invalid={Boolean(errors.passportNumber)} /><FieldError message={errors.passportNumber} /></label>
            <CountrySelect label="Issuing country" value={draft.passport.issuingCountry} onChange={(event) => {
              updateSection("passport", { issuingCountry: event.target.value, placeOfIssue: "" });
              setManualPlaceOfIssue(false);
            }} countries={countries} error={errors.issuingCountry} />
            <label className={labelClass}>
              Place of issue
              <select
                value={showManualPlaceOfIssue ? "__manual__" : draft.passport.placeOfIssue}
                disabled={!draft.passport.issuingCountry}
                onChange={(event) => {
                  if (event.target.value === "__manual__") {
                    setManualPlaceOfIssue(true);
                    updateSection("passport", { placeOfIssue: "" });
                    return;
                  }
                  setManualPlaceOfIssue(false);
                  updateSection("passport", { placeOfIssue: event.target.value });
                }}
                className={fieldClass()}
              >
                <option value="">{draft.passport.issuingCountry ? "Select place of issue" : "Select the issuing country first"}</option>
                {placeOfIssueOptions.map((place) => (
                  <option key={place} value={place} className="bg-white text-slate-800">
                    {place}
                  </option>
                ))}
                <option value="__manual__">Other / Enter manually</option>
              </select>
              {showManualPlaceOfIssue ? (
                <input
                  type="text"
                  value={draft.passport.placeOfIssue}
                  onChange={(event) => updateSection("passport", { placeOfIssue: event.target.value })}
                  className={fieldClass()}
                  placeholder="Enter exactly as printed on the passport"
                  aria-label="Enter place of issue manually"
                />
              ) : null}
            </label>
            <label className={labelClass}>Issue date *<input type="date" max={new Date().toISOString().slice(0, 10)} value={draft.passport.issueDate} onChange={(event) => updateSection("passport", { issueDate: event.target.value })} className={fieldClass(errors.issueDate)} aria-invalid={Boolean(errors.issueDate)} /><FieldError message={errors.issueDate} /></label>
            <label className={labelClass}>Expiry date *<input type="date" min={draft.passport.issueDate || undefined} value={draft.passport.expiryDate} onChange={(event) => updateSection("passport", { expiryDate: event.target.value })} className={fieldClass(errors.expiryDate)} aria-invalid={Boolean(errors.expiryDate)} /><FieldError message={errors.expiryDate} /></label>
          </div></div>
        </div> : null}

        {activeSection === "travel" ? <div className="space-y-6">
          <div><h3 className="text-base font-semibold text-slate-900">Travel plan</h3><p className="mt-1 text-sm text-slate-500">The destination and initial travel date came from your request. Update them here if your plans changed.</p></div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className={labelClass}>Purpose of travel *<select value={draft.travelPlan.purposeOfTravel} onChange={(event) => updateSection("travelPlan", { purposeOfTravel: event.target.value })} className={fieldClass(errors.purposeOfTravel)} aria-invalid={Boolean(errors.purposeOfTravel)}><option value="">Select purpose</option>{!travelPurposes.includes(draft.travelPlan.purposeOfTravel) && draft.travelPlan.purposeOfTravel ? <option value={draft.travelPlan.purposeOfTravel}>{draft.travelPlan.purposeOfTravel}</option> : null}{travelPurposes.map((purpose) => <option key={purpose} value={purpose}>{purpose}</option>)}</select><FieldError message={errors.purposeOfTravel} /></label>
            <label className={labelClass}>Intended arrival *<input type="date" value={draft.travelPlan.intendedArrival} onChange={(event) => updateSection("travelPlan", { intendedArrival: event.target.value })} className={fieldClass(errors.intendedArrival)} aria-invalid={Boolean(errors.intendedArrival)} /><FieldError message={errors.intendedArrival} /></label>
            <label className={labelClass}>Intended departure *<input type="date" min={draft.travelPlan.intendedArrival || undefined} value={draft.travelPlan.intendedDeparture} onChange={(event) => updateSection("travelPlan", { intendedDeparture: event.target.value })} className={fieldClass(errors.intendedDeparture)} aria-invalid={Boolean(errors.intendedDeparture)} /><FieldError message={errors.intendedDeparture} /></label>
            <label className={labelClass}>Entries requested *<select value={draft.travelPlan.entriesRequested} onChange={(event) => updateSection("travelPlan", { entriesRequested: event.target.value })} className={fieldClass(errors.entriesRequested)} aria-invalid={Boolean(errors.entriesRequested)}><option value="not_set">Select entry type</option><option value="single">Single entry</option><option value="multiple">Multiple entry</option><option value="transit">Transit</option></select><FieldError message={errors.entriesRequested} /></label>
            <label className={labelClass}>Funding source *<select value={draft.travelPlan.fundingSource} onChange={(event) => updateSection("travelPlan", { fundingSource: event.target.value })} className={fieldClass(errors.fundingSource)} aria-invalid={Boolean(errors.fundingSource)}><option value="">Select funding source</option>{!fundingSources.includes(draft.travelPlan.fundingSource) && draft.travelPlan.fundingSource ? <option value={draft.travelPlan.fundingSource}>{draft.travelPlan.fundingSource}</option> : null}{fundingSources.map((source) => <option key={source} value={source}>{source}</option>)}</select><FieldError message={errors.fundingSource} /></label>
            <label className={labelClass}>Sponsor name{draft.travelPlan.fundingSource === "Sponsor or family" ? " *" : ""}<input value={draft.travelPlan.sponsorName} onChange={(event) => updateSection("travelPlan", { sponsorName: event.target.value })} className={fieldClass(errors.sponsorName)} disabled={draft.travelPlan.fundingSource !== "Sponsor or family"} /><FieldError message={errors.sponsorName} /></label>
            <label className={`${labelClass} sm:col-span-2 lg:col-span-3`}>Address during the trip<input value={draft.travelPlan.destinationAddress} onChange={(event) => updateSection("travelPlan", { destinationAddress: event.target.value })} className={fieldClass()} placeholder="Hotel, host or temporary address if known" /></label>
          </div>
        </div> : null}

        {activeSection === "visa" ? <div className="space-y-8">
          <div><h3 className="text-base font-semibold text-slate-900">Questions for this Visa application</h3><p className="mt-1 max-w-3xl text-sm leading-6 text-slate-500">These questions are selected from the Visa type, destination and any additional information requested by your partner.</p></div>
          {questionnaireSections.length ? questionnaireSections.map(([section, questions]) => <fieldset key={section} className="border-t border-slate-200 pt-6 first:border-t-0 first:pt-0"><legend className="text-sm font-semibold text-slate-800">{section}</legend><div className="mt-4 grid gap-5 md:grid-cols-2">{questions.map((question) => {
            const answer = draft.questionnaireAnswers.find((entry) => entry.key === question.key)?.answer;
            const error = errors[`question_${question.key}`];
            const commonProps = { value: typeof answer === "string" ? answer : "", onChange: (event) => updateQuestionAnswer(question.key, event.target.value), className: fieldClass(error), "aria-invalid": Boolean(error) };
            return <label key={question.key} className={`${labelClass} ${question.type === "textarea" ? "md:col-span-2" : ""}`}><span>{question.label}{question.required ? " *" : ""}</span>{question.helpText ? <span className="mt-1 block text-xs font-normal leading-5 text-slate-500">{question.helpText}</span> : null}{question.type === "textarea" ? <textarea {...commonProps} className={`${fieldClass(error)} min-h-28 py-3`} /> : question.type === "select" ? <select {...commonProps}><option value="">Select answer</option>{(question.options || []).map((option) => <option key={option} value={option}>{option}</option>)}</select> : question.type === "boolean" ? <select value={typeof answer === "boolean" ? String(answer) : ""} onChange={(event) => updateQuestionAnswer(question.key, event.target.value === "" ? null : event.target.value === "true")} className={fieldClass(error)} aria-invalid={Boolean(error)}><option value="">Select Yes or No</option><option value="false">No</option><option value="true">Yes</option></select> : <input type={question.type === "date" ? "date" : "text"} {...commonProps} />}<FieldError message={error} /></label>;
          })}</div></fieldset>) : <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 text-sm text-slate-500">No additional questions are required for this application.</div>}
        </div> : null}

        {activeSection === "review" ? <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(300px,0.8fr)]">
          <div className="rounded-xl border border-sky-200 bg-sky-50 p-5"><div className="flex items-start gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-primary-blue"><FiBookOpen aria-hidden="true" /></span><div><h3 className="text-base font-semibold text-slate-900">Documents come after this form</h3><p className="mt-1 text-sm leading-6 text-slate-600">Submit these traveller details first. Your partner will review them, select the destination-specific documents required, and the upload list will then appear inside this traveller's submitted application.</p></div></div>{likelyDocuments.length ? <div className="mt-5"><p className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">Preparation guide only</p><div className="mt-3 grid gap-2 sm:grid-cols-2">{likelyDocuments.map((document) => <div key={document.key || document._id} className="flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-sm text-slate-600"><FiCheck className="shrink-0 text-sky-600" aria-hidden="true" /><span>{document.name}</span></div>)}</div><p className="mt-3 text-xs leading-5 text-slate-500">Do not upload these yet. The final checklist may differ by traveller, visa type and destination.</p></div> : null}</div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-5"><div className="flex items-center gap-2"><FiShield className="text-primary-blue" aria-hidden="true" /><h3 className="text-base font-semibold text-slate-900">Confirm before submitting</h3></div><p className="mt-2 text-sm leading-6 text-slate-500">Your partner uses this information to prepare the case and confirm the correct document checklist.</p><div className="mt-5 space-y-4">
            <label className="flex items-start gap-3 text-sm leading-6 text-slate-700"><input type="checkbox" checked={draft.clientIntake.informationConfirmed} onChange={(event) => updateSection("clientIntake", { informationConfirmed: event.target.checked })} className="mt-1 h-4 w-4 rounded border-slate-300 text-primary-blue" /><span>I confirm these details are complete and accurate.<FieldError message={errors.informationConfirmed} /></span></label>
            <label className="flex items-start gap-3 text-sm leading-6 text-slate-700"><input type="checkbox" checked={draft.clientIntake.consentToProcess} onChange={(event) => updateSection("clientIntake", { consentToProcess: event.target.checked })} className="mt-1 h-4 w-4 rounded border-slate-300 text-primary-blue" /><span>I consent to WONO and the selected partner processing this information and the documents requested later.<FieldError message={errors.consentToProcess} /></span></label>
            <label className="flex items-start gap-3 text-sm leading-6 text-slate-700"><input type="checkbox" checked={draft.clientIntake.representationAuthorized} onChange={(event) => updateSection("clientIntake", { representationAuthorized: event.target.checked })} className="mt-1 h-4 w-4 rounded border-slate-300 text-primary-blue" /><span>I authorize the partner to prepare or submit on my behalf where legally permitted. This is optional until confirmed with the partner.</span></label>
          </div></div>
        </div> : null}
      </div>

      <div className="flex flex-col gap-3 border-t border-slate-100 bg-slate-50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p className="text-xs leading-5 text-slate-500">Step {activeSectionIndex + 1} of {sections.length}. Your partner requests documents after the completed form is submitted.</p>
        <div className="flex flex-col gap-2 sm:flex-row">
          {!isFirstSection ? <button type="button" disabled={saving || submitting} onClick={goPrevious} className="inline-flex min-h-11 items-center justify-center rounded-full border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50">Previous</button> : null}
          <button type="button" disabled={saving || submitting} onClick={() => void onSave(draft)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-primary-blue bg-white px-5 text-sm font-semibold text-primary-blue transition hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-blue disabled:opacity-50"><FiSave aria-hidden="true" /> {saving ? "Saving..." : "Save draft"}</button>
          {isLastSection ? <button type="button" disabled={saving || submitting} onClick={() => void submit()} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary-blue px-6 text-sm font-semibold text-white transition hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-blue disabled:opacity-50"><FiSend aria-hidden="true" /> {submitting ? "Submitting..." : "Submit application"}</button> : <button type="button" disabled={saving || submitting} onClick={() => void goNext()} className="inline-flex min-h-11 items-center justify-center rounded-full bg-primary-blue px-6 text-sm font-semibold text-white transition hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-blue disabled:opacity-50">Save and continue</button>}
        </div>
      </div>
    </section>
  );
};

export const VisaClientIntakeSubmitted = ({ application, documentsContent = null }) => {
  const detail = (label, value, wide = false) => (
    <div className={wide ? "sm:col-span-2 lg:col-span-3" : ""}>
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="mt-1 break-words text-sm font-semibold leading-6 text-slate-800">{value || "Not provided"}</dd>
    </div>
  );
  const questions = application?.questionnaire || [];

  return (
    <section className="overflow-hidden rounded-2xl border border-emerald-200 bg-white">
      <div className="flex flex-col gap-4 bg-emerald-50 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-emerald-600"><FiCheck aria-hidden="true" /></span>
          <div>
            <h3 className="text-base font-semibold text-emerald-900">{application?.applicantSnapshot?.fullName || application?.applicationRef} submitted</h3>
            <p className="mt-1 text-sm leading-6 text-emerald-800/80">Your submitted details are locked for partner review. The final document checklist will appear below when it is ready.</p>
          </div>
        </div>
        <span className="shrink-0 text-xs font-semibold text-emerald-700">Partner review</span>
      </div>

      <div className="space-y-6 border-t border-emerald-100 p-5 sm:p-6">
        <div>
          <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div><h4 className="text-sm font-semibold text-slate-900">Submitted application details</h4><p className="mt-1 text-sm leading-6 text-slate-500">This is the information currently being reviewed by your Visa partner.</p></div>
            <span className="text-xs font-medium text-slate-500">{application?.applicationRef}</span>
          </div>

          <div className="mt-5 space-y-5">
            <section className="rounded-xl border border-slate-200 p-4 sm:p-5">
              <h5 className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">Applicant and passport</h5>
              <dl className="mt-4 grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
                {detail("Full name", application?.applicantSnapshot?.fullName)}
                {detail("Date of birth", displayDate(application?.applicantSnapshot?.dateOfBirth))}
                {detail("Nationality", application?.applicantSnapshot?.nationality)}
                {detail("Country of residence", application?.applicantSnapshot?.countryOfResidence)}
                {detail("Gender / sex", application?.applicantSnapshot?.gender)}
                {detail("Passport number", application?.passport?.number)}
                {detail("Issuing country", application?.passport?.issuingCountry)}
                {detail("Place of issue", application?.passport?.placeOfIssue)}
                {detail("Issue date", displayDate(application?.passport?.issueDate))}
                {detail("Expiry date", displayDate(application?.passport?.expiryDate))}
              </dl>
            </section>

            <section className="rounded-xl border border-slate-200 p-4 sm:p-5">
              <h5 className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">Travel plan</h5>
              <dl className="mt-4 grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
                {detail("Purpose of travel", application?.travelPlan?.purposeOfTravel)}
                {detail("Intended arrival", displayDate(application?.travelPlan?.intendedArrival))}
                {detail("Intended departure", displayDate(application?.travelPlan?.intendedDeparture))}
                {detail("Entries requested", application?.travelPlan?.entriesRequested?.replaceAll("_", " "))}
                {detail("Funding source", application?.travelPlan?.fundingSource)}
                {detail("Sponsor", application?.travelPlan?.sponsorName)}
                {detail("Address during the trip", application?.travelPlan?.destinationAddress, true)}
              </dl>
            </section>

            {questions.length ? <section className="rounded-xl border border-slate-200 p-4 sm:p-5">
              <h5 className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">Visa questionnaire</h5>
              <dl className="mt-4 grid gap-3 md:grid-cols-2">
                {questions.map((question) => <div key={question.key} className="rounded-lg bg-slate-50 px-3 py-3"><dt className="text-xs leading-5 text-slate-500">{question.label}</dt><dd className="mt-1 whitespace-pre-wrap text-sm font-semibold leading-6 text-slate-800">{question.type === "boolean" ? typeof question.answer === "boolean" ? question.answer ? "Yes" : "No" : "Not answered" : String(question.answer || "Not answered")}</dd></div>)}
              </dl>
            </section> : null}
          </div>
        </div>

        <div className="border-t border-slate-200 pt-6">
          {documentsContent || <div className="rounded-xl border border-slate-200 bg-slate-50 p-5"><h4 className="text-sm font-semibold text-slate-800">Waiting for the partner's document checklist</h4><p className="mt-1 text-sm leading-6 text-slate-500">No uploads are required yet. You will be notified when the partner selects the documents needed for this traveller.</p></div>}
        </div>
      </div>
    </section>
  );
};

export default VisaClientIntakeForm;
