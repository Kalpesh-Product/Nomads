import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { FiBriefcase, FiCheck, FiClock, FiFile, FiGlobe, FiMapPin, FiStar, FiUploadCloud } from "react-icons/fi";
import Container from "../components/Container";
import VisaClientIntakeForm, { VisaClientIntakeSubmitted } from "../components/VisaClientIntakeForm";
import useAxiosPrivate from "../hooks/useAxiosPrivate";
import { showErrorAlert, showSuccessAlert } from "../utils/alerts";

const documentStatusCopy = {
  requested: { label: "Upload required", className: "bg-amber-50 text-amber-700 border-amber-200" },
  reupload_requested: { label: "Re-upload needed", className: "bg-rose-50 text-rose-700 border-rose-200" },
  submitted: { label: "Submitted · awaiting review", className: "bg-blue-50 text-blue-700 border-blue-200" },
  approved: { label: "Approved", className: "bg-emerald-50 text-emerald-700 border-emerald-200" },
};

const unavailableLabel = (reasonCode) => {
  if (reasonCode === "declined") return "Declined";
  if (reasonCode === "expired") return "Expired";
  if (reasonCode === "plan_limit") return "Unavailable";
  return "Unavailable";
};

const unavailableReasonText = (partner) => {
  if (partner.unavailable === "declined") return `Declined${partner.unavailableReason ? `: ${partner.unavailableReason}` : ""}`;
  if (partner.unavailable === "expired") return "Did not respond in time";
  if (partner.unavailable === "plan_limit") return partner.unavailableReason || "This partner has reached their monthly lead limit.";
  return partner.unavailableReason || "Not available right now.";
};

const quoteStatusCopy = {
  accepted: { label: "You approved this quote", className: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  declined: { label: "Revision requested — your partner is preparing an updated quote", className: "bg-amber-50 text-amber-700 border-amber-200" },
  superseded: { label: "Replaced by a newer version", className: "bg-slate-50 text-slate-500 border-slate-200" },
};

const DocumentRequestRow = ({ document, onUpload, uploading }) => {
  const fileInputRef = useRef(null);
  const statusInfo = documentStatusCopy[document.status] || documentStatusCopy.requested;
  const canUpload = document.status === "requested" || document.status === "reupload_requested";

  return (
    <div className="flex flex-col gap-4 border-b border-slate-100 px-4 py-5 last:border-b-0 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
      <div className="min-w-0">
        <p className="text-sm font-medium text-slate-800">{document.name}{document.required ? <span className="ml-1 text-rose-500">*</span> : null}</p>
        <p className="mt-0.5 text-xs text-slate-400">{document.category}{document.deadline ? ` · Due ${new Date(document.deadline).toLocaleDateString("en", { day: "2-digit", month: "short", year: "numeric" })}` : ""}</p>
        {document.instructions ? <p className="mt-1 text-xs leading-5 text-slate-500">{document.instructions}</p> : null}
        {document.fileUrl ? <a href={document.fileUrl} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs text-primary-blue underline"><FiFile size={12} /> {document.fileName || "View uploaded file"}</a> : null}
        {document.status === "reupload_requested" && document.reviewNote ? <p className="mt-1 text-xs font-medium text-rose-600">{document.reviewNote}</p> : null}
      </div>
      <div className="flex flex-wrap items-center gap-2 lg:shrink-0 lg:justify-end">
        <span className={`inline-flex min-h-9 items-center rounded-full border px-3 py-1 text-xs font-medium ${statusInfo.className}`}>{statusInfo.label}</span>
        {canUpload ? (
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept=".jpg,.jpeg,.png,.webp,.pdf"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void onUpload(document._id, file);
                event.target.value = "";
              }}
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-primary-blue px-4 text-xs font-semibold text-primary-blue transition hover:bg-primary-blue hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-blue disabled:opacity-50"
            >
              <FiUploadCloud size={13} /> {uploading ? "Uploading..." : "Upload"}
            </button>
          </>
        ) : null}
      </div>
    </div>
  );
};

const statusCopy = {
  partner_selection: ["Choose your Visa Support partner", "Compare available partners for your destination and send your request."],
  awaiting_partner: ["Awaiting partner confirmation", "Your selected partner is reviewing the request. We will update this page when they respond."],
  accepted_awaiting_quote: ["Partner accepted your request", "Your partner is preparing a quote for your Visa Support requirements."],
  quote_received: ["Your Visa Support quote is ready", "Review the complete scope, fee breakdown, and timeline before approving it."],
  negotiating: ["Quote revision requested", "Your partner is reviewing the changes you requested."],
  quote_response_expired: ["Choose another partner", "The previous partner did not send a quote in time. You can select another available partner."],
  quote_accepted: ["Quote approved", "Pay securely below to confirm your Visa Support service."],
  payment_pending: ["Payment pending", "Complete your payment below to confirm your Visa Support service."],
  payment_confirmed: ["Payment confirmed", "Your partner has been notified and is processing your application."],
  in_progress: ["Application in progress", "Your partner is processing your Visa Support application. Check below for updates."],
  completed: ["Visa Support completed", "Your partner has marked this service as completed."],
  partner_declined: ["Choose another partner", "The selected partner could not take this request. You can select another available partner."],
  partner_response_expired: ["Choose another partner", "The previous partner did not respond in time. Select another available partner to continue."],
  cancelled: ["Case cancelled", "Your partner cancelled this case. Contact WONO support if you'd like to restart with a different partner."],
};

const CASE_STEPS = ["Request", "Partner", "Quote", "Payment & processing"];

const getCurrentStep = (status) => {
  if (["partner_selection", "partner_declined", "partner_response_expired", "quote_response_expired", "awaiting_partner"].includes(status)) return 1;
  if (["accepted_awaiting_quote", "quote_received", "negotiating", "quote_declined"].includes(status)) return 2;
  if (["quote_accepted", "payment_pending", "payment_confirmed", "in_progress", "completed"].includes(status)) return 3;
  return 0;
};

const formatRemainingTime = (dueAt, now) => {
  const remaining = new Date(dueAt).getTime() - now;
  if (!Number.isFinite(remaining) || remaining <= 0) return "Response window ended";
  const hours = Math.floor(remaining / 3_600_000);
  const minutes = Math.floor((remaining % 3_600_000) / 60_000);
  const seconds = Math.floor((remaining % 60_000) / 1_000);
  return `${hours}h ${minutes}m ${seconds}s remaining`;
};

const DeadlineCountdown = ({ dueAt, title, description }) => {
  const [now, setNow] = useState(0);

  useEffect(() => {
    const initialTimer = window.setTimeout(() => setNow(Date.now()), 0);
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(timer);
    };
  }, []);

  if (!dueAt) return null;
  return (
    <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-amber-700">{title}</p>
        <p className="mt-1 text-sm text-slate-600">{description}</p>
      </div>
      <div className="shrink-0 text-left sm:text-right">
        <p className="text-base font-semibold text-amber-800">{now ? formatRemainingTime(dueAt, now) : "Calculating response time…"}</p>
        <p className="mt-1 text-xs text-slate-500">Due {new Date(dueAt).toLocaleString("en", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}</p>
      </div>
    </div>
  );
};

const AiVisaSupportCase = () => {
  const { caseRef } = useParams();
  const client = useAxiosPrivate();
  const [record, setRecord] = useState(null);
  const [partners, setPartners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selecting, setSelecting] = useState("");
  const [quoteFeedback, setQuoteFeedback] = useState("");
  const [decidingQuote, setDecidingQuote] = useState("");
  const [uploadingDocumentId, setUploadingDocumentId] = useState("");
  const [payingQuote, setPayingQuote] = useState(false);
  const [startingApplications, setStartingApplications] = useState(false);
  const [savingApplicationRef, setSavingApplicationRef] = useState("");
  const [submittingApplicationRef, setSubmittingApplicationRef] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await client.get(`visa-support/cases/${caseRef}`);
      setRecord(data?.data || null);
      if (["partner_selection", "partner_declined", "partner_response_expired", "quote_response_expired"].includes(data?.data?.status)) {
        const partnerResponse = await client.get(`visa-support/cases/${caseRef}/eligible-partners`);
        setPartners(Array.isArray(partnerResponse?.data?.data) ? partnerResponse.data.data : []);
      } else {
        setPartners([]);
      }
    } catch (error) {
      void showErrorAlert(error?.response?.data?.message || "Could not load your Visa Support request.");
    } finally {
      setLoading(false);
    }
  }, [caseRef, client]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (record?.status !== "awaiting_partner" || !record?.partnerResponseDueAt) return undefined;
    const remaining = new Date(record.partnerResponseDueAt).getTime() - Date.now();
    const timer = window.setTimeout(() => void load(), Math.max(1_000, remaining + 1_000));
    return () => window.clearTimeout(timer);
  }, [load, record?.partnerResponseDueAt, record?.status]);

  useEffect(() => {
    if (!["accepted_awaiting_quote", "negotiating"].includes(record?.status) || !record?.quoteDueAt) return undefined;
    const remaining = new Date(record.quoteDueAt).getTime() - Date.now();
    const timer = window.setTimeout(() => void load(), Math.max(1_000, remaining + 1_000));
    return () => window.clearTimeout(timer);
  }, [load, record?.quoteDueAt, record?.status]);

  const selectedCompany = record?.partnerSnapshot?.companyName || "your selected partner";
  const copy = useMemo(() => {
    const base = statusCopy[record?.status] || ["Visa Support request", "Track each step of your request here."];
    if (record?.status === "partner_declined" && record?.partnerDecision?.reason) {
      return [base[0], `${selectedCompany} declined: ${record.partnerDecision.reason}`];
    }
    return base;
  }, [record?.status, record?.partnerDecision, selectedCompany]);
  const latestQuote = record?.quoteVersions?.at?.(-1) || record?.quoteVersions?.[record?.quoteVersions?.length - 1];
  const progressUpdates = useMemo(
    () => (record?.timeline || []).filter((event) => ["progress_update", "payment_confirmed", "case_completed"].includes(event.event)).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [record?.timeline],
  );

  const selectPartner = async (partnerId) => {
    setSelecting(partnerId);
    try {
      const { data } = await client.post(`visa-support/cases/${caseRef}/select-partner`, { partnerId });
      setRecord(data?.data || null);
      setPartners([]);
      await showSuccessAlert(`${data?.data?.partnerSnapshot?.companyName || "The partner"} is now reviewing your request.`, { title: "Partner selected" });
    } catch (error) {
      void showErrorAlert(error?.response?.data?.message || "Could not select this partner.");
    } finally {
      setSelecting("");
    }
  };

  const decideQuote = async (decision) => {
    if (decision === "declined" && !quoteFeedback.trim()) {
      void showErrorAlert("Tell the partner what should change in the revised quote.");
      return;
    }
    setDecidingQuote(decision);
    try {
      const { data } = await client.post(`visa-support/cases/${caseRef}/quote-decision`, {
        decision,
        reason: decision === "declined" ? quoteFeedback.trim() : "",
      });
      setRecord(data?.data || null);
      setQuoteFeedback("");
      await showSuccessAlert(data?.message || (decision === "accepted" ? "Quote approved." : "Revision requested."));
    } catch (error) {
      void showErrorAlert(error?.response?.data?.message || "Could not update this quote.");
    } finally {
      setDecidingQuote("");
    }
  };

  const uploadDocument = async (requestId, file) => {
    setUploadingDocumentId(requestId);
    try {
      const formData = new FormData();
      formData.append("document", file);
      const { data } = await client.post(`visa-support/cases/${caseRef}/document-requests/${requestId}/submit`, formData);
      setRecord(data?.data || null);
      await showSuccessAlert(data?.message || "Document uploaded.");
    } catch (error) {
      void showErrorAlert(error?.response?.data?.message || "Could not upload this document.");
    } finally {
      setUploadingDocumentId("");
    }
  };

  const payQuote = async () => {
    setPayingQuote(true);
    try {
      const { data } = await client.post(`visa-support/cases/${caseRef}/payment-link`);
      if (data?.paymentLinkUrl) {
        window.location.href = data.paymentLinkUrl;
      } else {
        setRecord(data?.data || null);
      }
    } catch (error) {
      void showErrorAlert(error?.response?.data?.message || "Could not start payment.");
    } finally {
      setPayingQuote(false);
    }
  };

  const startApplications = async () => {
    setStartingApplications(true);
    try {
      const { data } = await client.post(`visa-support/cases/${caseRef}/applications/start`);
      setRecord(data?.data || null);
      await showSuccessAlert(data?.message || "Your Visa application details are ready.");
    } catch (error) {
      void showErrorAlert(error?.response?.data?.message || "Could not open the Visa application details.");
    } finally {
      setStartingApplications(false);
    }
  };

  const saveApplication = async (applicationRef, draft, notify = true) => {
    setSavingApplicationRef(applicationRef);
    try {
      const { data } = await client.patch(`visa-support/cases/${caseRef}/applications/${applicationRef}`, draft);
      setRecord(data?.data || null);
      if (notify) await showSuccessAlert(data?.message || "Application draft saved.");
      return true;
    } catch (error) {
      void showErrorAlert(error?.response?.data?.message || "Could not save this application.");
      return false;
    } finally {
      setSavingApplicationRef("");
    }
  };

  const submitApplication = async (applicationRef, draft) => {
    setSubmittingApplicationRef(applicationRef);
    try {
      const saved = await saveApplication(applicationRef, draft, false);
      if (!saved) return;
      const { data } = await client.post(`visa-support/cases/${caseRef}/applications/${applicationRef}/submit`);
      setRecord(data?.data || null);
      await showSuccessAlert(data?.message || "Application sent to your Visa Support partner.");
    } catch (error) {
      void showErrorAlert(error?.response?.data?.message || "Could not submit this application.");
    } finally {
      setSubmittingApplicationRef("");
    }
  };

  if (loading) {
    return <div className="flex min-h-[60vh] items-center justify-center text-slate-500">Loading your request...</div>;
  }

  const currentStep = getCurrentStep(record?.status);
  const statusLabel = String(record?.status || "pending").replaceAll("_", " ");

  return (
    <main className="w-full text-slate-900">
      <Container padding={false} className="w-full">
      <div className="mt-6 pb-10">
          <section className="overflow-hidden rounded-2xl border border-sky-200 bg-white">
            <div className="bg-[#EDF8FF] p-5 sm:p-7 lg:p-8">
              <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-primary-blue ring-1 ring-sky-100">Visa Support</span>
                    <span className="text-xs font-medium text-slate-500">{record?.caseRef}</span>
                  </div>
                  <div className="mt-4 flex items-start gap-3 sm:items-center sm:gap-4">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-primary-blue ring-1 ring-sky-100">
                      <FiFile size={21} aria-hidden="true" />
                    </div>
                    <h1 className="max-w-3xl text-2xl font-bold text-slate-950 sm:text-3xl">{copy[0]}</h1>
                  </div>
                  <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600 sm:text-base">
                    {record?.status === "awaiting_partner" ? `${selectedCompany} is reviewing your request.` : copy[1]}
                  </p>
                </div>
                <span className="inline-flex min-h-10 shrink-0 items-center gap-2 self-start rounded-full border border-blue-200 bg-white px-4 text-sm font-semibold capitalize text-primary-blue">
                  <FiClock aria-hidden="true" /> {statusLabel}
                </span>
              </div>

              <dl className="mt-6 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-5">
                {[
                  ["Visa type", record?.requestDetails?.visaType || "—"],
                  ["Destination", [record?.requestDetails?.destinationCountry, record?.requestDetails?.destinationState].filter(Boolean).join(" · ") || "—"],
                  ["Travel date", record?.requestDetails?.travelDate ? new Date(record.requestDetails.travelDate).toLocaleDateString("en", { day: "2-digit", month: "short", year: "numeric" }) : "—"],
                  ["People travelling", record?.requestDetails?.travellers || "—"],
                  ["Partner", record?.partnerSnapshot?.companyName || "Not selected"],
                ].map(([label, value]) => (
                  <div key={label} className="min-w-0 rounded-xl border border-sky-100 bg-white p-4">
                    <dt className="text-xs text-slate-400">{label}</dt>
                    <dd className="mt-1 break-words font-semibold text-slate-800">{value}</dd>
                  </div>
                ))}
              </dl>

            </div>
          </section>

          <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-lg font-semibold text-slate-950">Request progress</h2>
                <p className="mt-1 text-sm text-slate-500">Follow the four stages from partner selection to processing.</p>
              </div>
              <p className="text-sm font-semibold text-primary-blue">Step {Math.min(currentStep + 1, CASE_STEPS.length)} of {CASE_STEPS.length}</p>
            </div>
            <ol className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {CASE_STEPS.map((step, index) => {
                const isComplete = index < currentStep || record?.status === "completed";
                const isCurrent = index === currentStep && record?.status !== "completed";
                return (
                  <li key={step} className={`flex min-h-16 items-center gap-3 rounded-xl border p-3 ${isCurrent ? "border-primary-blue bg-blue-50" : isComplete ? "border-emerald-200 bg-emerald-50" : "border-slate-200 bg-slate-50"}`}>
                    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${isCurrent ? "bg-primary-blue text-white" : isComplete ? "bg-emerald-600 text-white" : "bg-white text-slate-400"}`}>
                      {isComplete ? <FiCheck aria-hidden="true" /> : index + 1}
                    </span>
                    <span className={`text-sm font-semibold ${isCurrent ? "text-primary-blue" : isComplete ? "text-emerald-700" : "text-slate-500"}`}>{step}</span>
                  </li>
                );
              })}
            </ol>
            {record?.status === "awaiting_partner" ? <DeadlineCountdown dueAt={record?.partnerResponseDueAt} title="Awaiting partner response" description="If the partner does not respond before the deadline, you can choose another partner." /> : null}
            {["accepted_awaiting_quote", "negotiating"].includes(record?.status) ? <DeadlineCountdown dueAt={record?.quoteDueAt} title="Awaiting partner's quote" description="If the partner does not send a quote before the deadline, you can choose another partner." /> : null}
          </section>

          {latestQuote ? (
            <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="flex flex-col gap-4 border-b border-sky-100 bg-[#EDF8FF] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
                <div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary-blue">Quote version {latestQuote.version}</p><h2 className="mt-1 text-2xl font-semibold">{selectedCompany}</h2><p className="mt-1 text-sm text-slate-500">Valid until {new Date(latestQuote.validUntil).toLocaleDateString("en", { day: "2-digit", month: "short", year: "numeric" })}</p>{quoteStatusCopy[latestQuote.status] ? <span className={`mt-2 inline-flex rounded-full border px-3 py-1 text-xs font-medium ${quoteStatusCopy[latestQuote.status].className}`}>{quoteStatusCopy[latestQuote.status].label}</span> : null}</div>
                <div className="w-full rounded-xl bg-primary-blue px-5 py-4 text-white sm:w-auto sm:min-w-48"><p className="text-xs text-white/70">Total to pay</p><p className="mt-1 break-words text-2xl font-semibold">{latestQuote.currency} {(latestQuote.clientTotalAmount ?? latestQuote.totalAmount ?? latestQuote.amount).toLocaleString()}</p></div>
              </div>
              <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-2">
                <div><h3 className="text-sm font-semibold">Fee breakdown</h3><div className="mt-3 divide-y divide-slate-100 rounded-2xl border border-slate-100 px-4 text-sm"><div className="flex justify-between py-3"><span className="text-slate-500">Professional service fee</span><span>{latestQuote.currency} {(latestQuote.serviceFee ?? latestQuote.amount).toLocaleString()}</span></div><div className="flex justify-between py-3"><span className="text-slate-500">Government / embassy fee</span><span>{latestQuote.currency} {(latestQuote.governmentFee || 0).toLocaleString()}</span></div><div className="flex justify-between py-3"><span className="text-slate-500">Other charges</span><span>{latestQuote.currency} {(latestQuote.otherCharges || 0).toLocaleString()}</span></div>{latestQuote.discount ? <div className="flex justify-between py-3 text-emerald-700"><span>Discount</span><span>− {latestQuote.currency} {latestQuote.discount.toLocaleString()}</span></div> : null}<div className="flex justify-between py-3"><span className="text-slate-500">Tax ({latestQuote.taxRate || 0}%)</span><span>{latestQuote.currency} {(latestQuote.taxAmount || 0).toLocaleString()}</span></div>{latestQuote.platformFeeAmount ? <div className="flex justify-between py-3"><span className="text-slate-500">WONO platform fee ({latestQuote.platformFeePercent}%)</span><span>{latestQuote.currency} {latestQuote.platformFeeAmount.toLocaleString()}</span></div> : null}</div><div className="mt-4 grid gap-3 sm:grid-cols-2"><div className="rounded-2xl bg-slate-50 p-4"><p className="text-xs text-slate-400">Expected timeline</p><p className="mt-1 text-sm font-semibold">{latestQuote.expectedTimeline}</p></div><div className="rounded-2xl bg-slate-50 p-4"><p className="text-xs text-slate-400">Payment terms</p><p className="mt-1 text-sm leading-5">{latestQuote.paymentTerms || "Shared after approval"}</p></div></div></div>
                <div className="space-y-5"><div><h3 className="text-sm font-semibold">Included services</h3><div className="mt-3 space-y-2">{latestQuote.inclusions?.map((item) => <p key={item} className="flex items-start gap-2 text-sm text-slate-600"><FiCheck className="mt-0.5 shrink-0 text-emerald-600" />{item}</p>)}</div></div>{latestQuote.exclusions?.length ? <div><h3 className="text-sm font-semibold">Not included</h3><div className="mt-3 space-y-2">{latestQuote.exclusions.map((item) => <p key={item} className="flex items-start gap-2 text-sm text-slate-500"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-300" />{item}</p>)}</div></div> : null}{latestQuote.notes ? <div className="rounded-2xl border border-blue-100 bg-blue-50 p-4"><p className="text-xs font-semibold text-primary-blue">Partner note</p><p className="mt-2 text-sm leading-6 text-slate-600">{latestQuote.notes}</p></div> : null}</div>
              </div>
              {record?.status === "quote_received" ? <div className="border-t border-slate-100 bg-slate-50 p-5 sm:p-6"><label className="text-xs font-semibold text-slate-600">Need a change?<textarea value={quoteFeedback} onChange={(event) => setQuoteFeedback(event.target.value)} placeholder="Describe the changes you need before asking for a revised quote." className="mt-2 min-h-24 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm font-normal outline-none focus:border-primary-blue focus:ring-2 focus:ring-blue-100" /></label><div className="mt-4 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"><button type="button" disabled={Boolean(decidingQuote)} onClick={() => void decideQuote("declined")} className="min-h-11 w-full rounded-full border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 disabled:opacity-50 sm:w-auto">{decidingQuote === "declined" ? "Sending..." : "Request Revision"}</button><button type="button" disabled={Boolean(decidingQuote)} onClick={() => void decideQuote("accepted")} className="min-h-11 w-full rounded-full bg-primary-blue px-6 text-sm font-semibold text-white disabled:opacity-50 sm:w-auto">{decidingQuote === "accepted" ? "Approving..." : "Approve Quote"}</button></div></div> : null}
              {["quote_accepted", "payment_pending"].includes(record?.status) ? (
                <div className="flex flex-col gap-3 border-t border-slate-100 bg-slate-50 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm text-slate-600">Pay securely by card to confirm your Visa Support service. Your partner starts processing as soon as payment is received.</p>
                  <button type="button" disabled={payingQuote} onClick={() => void payQuote()} className="min-h-11 w-full shrink-0 rounded-full bg-emerald-600 px-6 text-sm font-semibold text-white disabled:opacity-50 sm:w-auto">{payingQuote ? "Redirecting..." : "Pay Now"}</button>
                </div>
              ) : null}
              {record?.status === "payment_confirmed" ? <div className="border-t border-slate-100 bg-emerald-50 px-6 py-5 text-sm font-medium text-emerald-700">Payment received — your partner has been notified and is processing your application.</div> : null}
            </section>
          ) : null}

          {["payment_confirmed", "in_progress", "completed"].includes(record?.status) ? (
            <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="border-b border-sky-100 bg-[#EDF8FF] p-5 sm:p-6">
                <h2 className="text-xl font-semibold">Application progress</h2>
                <p className="mt-1 text-sm text-slate-500">Updates your partner posts while processing your Visa Support application.</p>
              </div>
              <div className="divide-y divide-slate-100 p-5 sm:p-6">
                {progressUpdates.length ? progressUpdates.map((event) => (
                  <div key={event._id || event.createdAt} className="py-3">
                    <p className="text-sm text-slate-700">{event.message}</p>
                    <p className="mt-1 text-xs text-slate-400">{new Date(event.createdAt).toLocaleString("en", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}</p>
                  </div>
                )) : <p className="py-3 text-sm text-slate-400">No updates posted yet.</p>}
              </div>
            </section>
          ) : null}

          {["payment_confirmed", "in_progress"].includes(record?.status) && !record?.visaApplications?.length ? (
            <section className="mt-6 rounded-2xl border border-blue-200 bg-blue-50 p-5 sm:p-6">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-primary-blue"><FiFile size={20} aria-hidden="true" /></span><div><h2 className="text-xl font-semibold text-slate-950">Complete your Visa application details</h2><p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600">Add the passport and travel details for every traveller. Your partner will review them and confirm the final destination-specific documents before authority submission.</p></div></div>
                <button type="button" disabled={startingApplications} onClick={() => void startApplications()} className="min-h-11 shrink-0 rounded-full bg-primary-blue px-6 text-sm font-semibold text-white transition hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-blue disabled:opacity-50">{startingApplications ? "Preparing..." : "Start Application"}</button>
              </div>
            </section>
          ) : null}

          {record?.visaApplications?.length ? (
            <div className="mt-6 space-y-5">
              <div><h2 className="text-2xl font-semibold text-slate-950">Visa applications</h2><p className="mt-1 text-sm text-slate-500">Complete and submit one application for each traveller.</p></div>
              {record.visaApplications.map((application) => {
                const intakeSubmitted = application?.clientIntake?.status === "submitted";
                if (intakeSubmitted) return <VisaClientIntakeSubmitted key={`${application.applicationRef}-${application.updatedAt || "submitted"}`} application={application} />;
                return <VisaClientIntakeForm key={`${application.applicationRef}-${application.updatedAt || "draft"}`} application={application} saving={savingApplicationRef === application.applicationRef} submitting={submittingApplicationRef === application.applicationRef} onSave={(draft) => saveApplication(application.applicationRef, draft)} onSubmit={(draft) => submitApplication(application.applicationRef, draft)} />;
              })}
            </div>
          ) : null}

          {record?.documentRequests?.length ? (
            <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="border-b border-sky-100 bg-[#EDF8FF] p-5 sm:p-6">
                <h2 className="text-xl font-semibold">Documents requested</h2>
                <p className="mt-1 text-sm text-slate-500">Upload each document securely. Your partner is notified as soon as a file is submitted.</p>
              </div>
              <div>
                {record.documentRequests.map((document) => (
                  <DocumentRequestRow
                    key={document._id}
                    document={document}
                    uploading={uploadingDocumentId === document._id}
                    onUpload={uploadDocument}
                  />
                ))}
              </div>
            </section>
          ) : null}

          {partners.length ? (
            <section className="mt-6">
              <div className="mb-5">
                <h2 className="text-2xl font-semibold">Available partners</h2>
                <p className="mt-1 text-sm text-slate-500">Matched using the destination and services in your request.</p>
              </div>
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {partners.map((partner) => (
                  <article key={partner.id} className={`flex h-full min-w-0 flex-col rounded-2xl border p-5 transition sm:p-6 ${partner.unavailable ? "border-slate-200 bg-slate-50 opacity-75" : "border-slate-200 bg-white hover:border-blue-300"}`}>
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-blue-50 text-primary-blue">
                        {partner.companyLogo?.url ? <img src={partner.companyLogo.url} alt="" className="h-full w-full object-cover" /> : <FiBriefcase size={20} aria-hidden="true" />}
                      </div>
                      {partner.unavailable ? (
                        <span className="rounded-full bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700">{unavailableLabel(partner.unavailable)}</span>
                      ) : (
                        <div className="flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700"><FiStar /> {partner.rating || "New"}</div>
                      )}
                    </div>
                    <h3 className="mt-5 break-words text-xl font-semibold">{partner.companyName}</h3>
                    <p className="mt-1 break-words text-sm text-slate-500">{partner.fullName}</p>
                    <div className="mt-4 space-y-3 text-sm text-slate-600">
                      <p className="flex items-start gap-2"><FiMapPin className="mt-0.5 shrink-0 text-primary-blue" /> <span className="break-words">{[partner.city, partner.state, partner.country].filter(Boolean).join(", ") || "Global support"}</span></p>
                      <p className="flex items-start gap-2"><FiGlobe className="mt-0.5 shrink-0 text-primary-blue" /> <span className="break-words">Visa support for {[record?.requestDetails?.destinationCountry, record?.requestDetails?.destinationState].filter(Boolean).join(", ") || "your requested destination"}</span></p>
                      <p className="flex items-start gap-2"><FiClock className="mt-0.5 shrink-0 text-primary-blue" /> {partner.responseTimeMinutes ? `Typically responds in ~${partner.responseTimeMinutes} min` : "Response time not available yet"}</p>
                      <p className="flex items-start gap-2"><FiCheck className="mt-0.5 shrink-0 text-emerald-600" /> {partner.leadsClosed || 0} cases supported</p>
                    </div>
                    <div className="mt-auto pt-6">
                      {partner.unavailable ? (
                        <>
                          <p className="mb-2 text-xs leading-5 text-rose-600">{unavailableReasonText(partner)}</p>
                          <button type="button" disabled className="inline-flex min-h-11 w-full cursor-not-allowed items-center justify-center rounded-full bg-slate-200 px-5 text-sm font-semibold text-slate-500">Not Available</button>
                        </>
                      ) : (
                        <button type="button" disabled={Boolean(selecting)} onClick={() => void selectPartner(partner.id)} className="inline-flex min-h-11 w-full items-center justify-center rounded-full bg-slate-950 px-5 text-sm font-semibold text-white transition hover:bg-primary-blue focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-blue disabled:opacity-50">{selecting === partner.id ? "Sending request..." : "Choose Partner"}</button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ) : null}

          {partners.length > 0 && partners.every((partner) => partner.unavailable) ? <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center sm:p-10"><h2 className="text-xl font-semibold">No fresh partner is available right now</h2><p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-slate-500">Every matched partner above has already declined or missed the window. The WONO team can still help find alternative coverage.</p></div> : null}

          {!partners.length && ["partner_selection", "partner_declined", "partner_response_expired", "quote_response_expired"].includes(record?.status) ?<div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center sm:p-10"><h2 className="text-xl font-semibold">No matching partner is available yet</h2><p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-slate-500">The WONO team can still review your request and help find suitable coverage.</p></div> : null}
      </div>
      </Container>
    </main>
  );
};

export default AiVisaSupportCase;
