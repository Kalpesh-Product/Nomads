import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { FiAlertTriangle, FiBriefcase, FiCheck, FiCheckCircle, FiClock, FiExternalLink, FiFile, FiGlobe, FiLoader, FiMail, FiMapPin, FiPhone, FiSend, FiStar, FiTrash2, FiUploadCloud } from "react-icons/fi";
import Container from "../components/Container";
import VisaClientIntakeForm, { VisaClientIntakeSubmitted } from "../components/VisaClientIntakeForm";
import useAxiosPrivate from "../hooks/useAxiosPrivate";
import { showErrorAlert, showSuccessAlert } from "../utils/alerts";

const documentStatusCopy = {
  requested: { label: "Upload required", className: "bg-amber-50 text-amber-700 border-amber-200" },
  reupload_requested: { label: "Re-upload needed", className: "bg-rose-50 text-rose-700 border-rose-200" },
  uploaded: { label: "Draft · not submitted", className: "bg-violet-50 text-violet-700 border-violet-200" },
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

const MAX_DOCUMENT_SIZE = 5 * 1024 * 1024;
const ALLOWED_DOCUMENT_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);

const DocumentRequestRow = ({ document, onUpload, onSubmit, onRemove, uploading, uploadProgress, submitting }) => {
  const fileInputRef = useRef(null);
  const statusInfo = documentStatusCopy[document.status] || documentStatusCopy.requested;
  const isDraft = document.status === "uploaded";
  const canUpload = document.status === "requested" || document.status === "reupload_requested" || isDraft;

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
              <FiUploadCloud size={13} /> {uploading ? `Uploading ${uploadProgress || 0}%` : isDraft ? "Replace" : "Upload"}
            </button>
          </>
        ) : null}
        {isDraft ? <button type="button" disabled={uploading || submitting} onClick={() => void onRemove(document._id)} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-rose-200 bg-white px-4 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-50"><FiTrash2 size={13} /> Remove</button> : null}
        {isDraft ? <button type="button" disabled={uploading || submitting} onClick={() => void onSubmit(document._id)} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-primary-blue px-4 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"><FiSend size={13} /> {submitting ? "Submitting..." : "Submit document"}</button> : null}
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

const CASE_STEPS = ["Request", "Partner", "Quote", "Payment", "Application form", "Documents", "Processing", "Completed"];

const getCurrentStep = (record) => {
  const status = record?.status;
  if (status === "completed") return 7;
  if (["partner_selection", "partner_declined", "partner_response_expired", "quote_response_expired", "awaiting_partner"].includes(status)) return 1;
  if (["accepted_awaiting_quote", "quote_received", "negotiating", "quote_declined"].includes(status)) return 2;
  if (["quote_accepted", "payment_pending"].includes(status)) return 3;
  if (["payment_confirmed", "in_progress"].includes(status)) {
    const applications = record?.visaApplications || [];
    if (!applications.length || applications.some((application) => application?.clientIntake?.status !== "submitted")) return 4;
    const processingStatuses = new Set(["ready_to_submit", "appointment_scheduled", "submitted", "under_review", "approved", "rejected", "withdrawn", "completed"]);
    if (applications.some((application) => processingStatuses.has(application.status))) return 6;
    const documents = record?.documentRequests || [];
    const documentsOutstanding = documents.some((document) => document.status !== "approved");
    if (!documents.length || documentsOutstanding) return 5;
    return 6;
  }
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

const formatMoney = (amount, currency) => {
  try {
    return new Intl.NumberFormat("en", {
      style: "currency",
      currency: String(currency || "USD").toUpperCase(),
    }).format(Number(amount || 0));
  } catch {
    return `${String(currency || "USD").toUpperCase()} ${Number(amount || 0).toLocaleString()}`;
  }
};

const VisaPaymentResult = ({ record, invoiceUrl, timedOut, onRetry, onContinue }) => {
  const confirmed = ["payment_confirmed", "in_progress", "completed"].includes(record?.status);
  const paymentEvent = [...(record?.timeline || [])].reverse().find((event) => event.event === "payment_confirmed");
  const amount = paymentEvent?.metadata?.amount
    ?? record?.quoteVersions?.find((quote) => String(quote._id) === String(record?.acceptedQuoteVersionId))?.clientTotalAmount
    ?? record?.quoteVersions?.at?.(-1)?.clientTotalAmount;
  const currency = paymentEvent?.metadata?.currency ?? record?.quoteVersions?.at?.(-1)?.currency ?? "USD";

  return (
    <main className="w-full text-slate-900">
      <Container padding={false} className="w-full">
        <div className="flex min-h-[70vh] items-center justify-center py-10">
          <section className="w-full max-w-2xl overflow-hidden rounded-2xl border border-sky-200 bg-white shadow-[0_18px_45px_rgba(30,61,115,0.12)]">
            <div className={`px-6 py-9 text-center sm:px-10 ${confirmed ? "bg-emerald-50" : timedOut ? "bg-amber-50" : "bg-[#EDF8FF]"}`}>
              <span className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-white ${confirmed ? "text-emerald-600" : timedOut ? "text-amber-600" : "text-primary-blue"}`}>
                {confirmed ? <FiCheckCircle size={34} aria-hidden="true" /> : timedOut ? <FiAlertTriangle size={32} aria-hidden="true" /> : <FiLoader size={32} className="animate-spin" aria-hidden="true" />}
              </span>
              <h1 className="mt-5 text-2xl font-bold text-slate-950 sm:text-3xl">
                {confirmed ? "Payment successful" : timedOut ? "Payment confirmation is taking longer" : "Confirming your payment"}
              </h1>
              <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-slate-600 sm:text-base">
                {confirmed
                  ? "Your Visa Support service is active. Complete one application form for each traveller so your partner can begin document review."
                  : timedOut
                    ? "Your payment may still be processing. You will receive an email when it is confirmed, and you can safely check again."
                    : "We are waiting for secure confirmation from the payment provider. This usually takes only a few seconds."}
              </p>
            </div>

            <div className="p-6 sm:p-8">
              {confirmed ? (
                <>
                  <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 px-4 text-sm">
                    <div className="flex items-center justify-between gap-4 py-3"><dt className="text-slate-500">Case</dt><dd className="font-semibold text-slate-800">{record.caseRef}</dd></div>
                    <div className="flex items-center justify-between gap-4 py-3"><dt className="text-slate-500">Partner</dt><dd className="text-right font-semibold text-slate-800">{record?.partnerSnapshot?.companyName || "Visa Support partner"}</dd></div>
                    {amount ? <div className="flex items-center justify-between gap-4 py-3"><dt className="text-slate-500">Amount paid</dt><dd className="font-semibold text-slate-800">{formatMoney(amount, currency)}</dd></div> : null}
                  </dl>
                  <div className="mt-5 rounded-xl bg-blue-50 p-4 text-sm leading-6 text-blue-900">
                    <p className="font-semibold">What happens next</p>
                    <p className="mt-1 text-blue-800">You submit the traveller details first. Your partner then reviews them, requests the destination-specific documents, and updates the application status while completing official work outside WONO.</p>
                  </div>
                  <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                    {invoiceUrl ? <a href={invoiceUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-primary-blue bg-white px-5 text-sm font-semibold text-primary-blue hover:bg-blue-50">View invoice <FiExternalLink aria-hidden="true" /></a> : null}
                    <button type="button" onClick={onContinue} className="min-h-11 rounded-full bg-primary-blue px-6 text-sm font-semibold text-white hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-blue">Continue to application</button>
                  </div>
                </>
              ) : (
                <div className="text-center">
                  <p className="text-sm text-slate-600">Please keep this page open while the confirmation completes.</p>
                  {timedOut ? <button type="button" onClick={onRetry} className="mt-5 min-h-11 rounded-full bg-primary-blue px-6 text-sm font-semibold text-white hover:bg-blue-700">Check again</button> : <div className="mx-auto mt-5 h-1.5 max-w-xs overflow-hidden rounded-full bg-slate-100"><div className="h-full w-2/3 animate-pulse rounded-full bg-primary-blue" /></div>}
                </div>
              )}
            </div>
          </section>
        </div>
      </Container>
    </main>
  );
};

const AiVisaSupportCase = () => {
  const { caseRef } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const client = useAxiosPrivate();
  const [record, setRecord] = useState(null);
  const [partners, setPartners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selecting, setSelecting] = useState("");
  const [quoteFeedback, setQuoteFeedback] = useState("");
  const [counterAmount, setCounterAmount] = useState("");
  const [showNegotiation, setShowNegotiation] = useState(false);
  const [decidingQuote, setDecidingQuote] = useState("");
  const [uploadingDocumentId, setUploadingDocumentId] = useState("");
  const [documentUploadProgress, setDocumentUploadProgress] = useState({});
  const [submittingDocumentId, setSubmittingDocumentId] = useState("");
  const [showApplications, setShowApplications] = useState(false);
  const [payingQuote, setPayingQuote] = useState(false);
  const [startingApplications, setStartingApplications] = useState(false);
  const [savingApplicationRef, setSavingApplicationRef] = useState("");
  const [submittingApplicationRef, setSubmittingApplicationRef] = useState("");
  const [paymentConfirmationTimedOut, setPaymentConfirmationTimedOut] = useState(false);
  const [reviewRating, setReviewRating] = useState(0);
  const [reviewText, setReviewText] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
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
      if (!silent) setLoading(false);
    }
  }, [caseRef, client]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!record?.serviceReview) return;
    setReviewRating(Number(record.serviceReview.rating || 0));
    setReviewText(record.serviceReview.review || "");
  }, [record?.serviceReview]);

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

  useEffect(() => {
    if (record?.status !== "negotiating" || record?.waitingOn !== "partner") return undefined;
    const timer = window.setInterval(() => void load(), 20_000);
    return () => window.clearInterval(timer);
  }, [load, record?.status, record?.waitingOn]);

  const returnedFromPayment = searchParams.get("payment") === "result";
  const paymentConfirmed = ["payment_confirmed", "in_progress", "completed"].includes(record?.status);

  useEffect(() => {
    if (!returnedFromPayment || paymentConfirmed || paymentConfirmationTimedOut) return undefined;
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      if (Date.now() - startedAt >= 90_000) {
        setPaymentConfirmationTimedOut(true);
        window.clearInterval(timer);
        return;
      }
      void load({ silent: true });
    }, 2_500);
    return () => window.clearInterval(timer);
  }, [load, paymentConfirmationTimedOut, paymentConfirmed, returnedFromPayment]);

  useEffect(() => {
    if (!returnedFromPayment || paymentConfirmed || paymentConfirmationTimedOut) return undefined;
    const warn = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [paymentConfirmationTimedOut, paymentConfirmed, returnedFromPayment]);

  const selectedCompany = record?.partnerSnapshot?.companyName || "your selected partner";
  const copy = useMemo(() => {
    const base = statusCopy[record?.status] || ["Visa Support request", "Track each step of your request here."];
    if (record?.status === "partner_declined" && record?.partnerDecision?.reason) {
      return [base[0], `${selectedCompany} declined: ${record.partnerDecision.reason}`];
    }
    if (record?.status === "negotiating" && record?.waitingOn === "client") {
      return ["Your partner sent a revised offer", "Review the new amount, accept and pay, or continue negotiating."];
    }
    if (record?.status === "negotiating" && record?.waitingOn === "partner") {
      return ["Counter-offer sent", "Your partner is reviewing your proposed professional service fee."];
    }
    return base;
  }, [record?.status, record?.waitingOn, record?.partnerDecision, selectedCompany]);
  const latestQuote = record?.quoteVersions?.at?.(-1) || record?.quoteVersions?.[record?.quoteVersions?.length - 1];
  const activePartnerOffer = useMemo(
    () => [...(record?.negotiationOffers || [])]
      .reverse()
      .find((offer) => offer.proposedBy === "partner" && offer.status === "pending"),
    [record?.negotiationOffers],
  );
  const activeServiceFee = Number(activePartnerOffer?.amount ?? latestQuote?.serviceFee ?? latestQuote?.amount ?? 0);
  const displayedQuote = useMemo(() => {
    if (!latestQuote || !activePartnerOffer) return latestQuote;
    const serviceFee = Number(activePartnerOffer.amount || 0);
    const governmentFee = Number(latestQuote.governmentFee || 0);
    const otherCharges = Number(latestQuote.otherCharges || 0);
    const discount = Number(latestQuote.discount || 0);
    const taxRate = Number(latestQuote.taxRate || 0);
    const subtotal = Math.max(0, serviceFee + governmentFee + otherCharges - discount);
    const taxAmount = Number(((subtotal * taxRate) / 100).toFixed(2));
    const totalAmount = Number((subtotal + taxAmount).toFixed(2));
    const platformFeePercent = Number(latestQuote.platformFeePercent || 0);
    const platformFeeAmount = Number(((totalAmount * platformFeePercent) / 100).toFixed(2));
    return {
      ...latestQuote,
      serviceFee,
      subtotal,
      taxAmount,
      totalAmount,
      platformFeeAmount,
      clientTotalAmount: Number((totalAmount + platformFeeAmount).toFixed(2)),
    };
  }, [activePartnerOffer, latestQuote]);
  const progressUpdates = useMemo(
    () => (record?.timeline || []).filter((event) => ["progress_update", "payment_confirmed", "case_completed"].includes(event.event)).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [record?.timeline],
  );
  const paymentEvent = useMemo(
    () => [...(record?.timeline || [])].reverse().find((event) => event.event === "payment_confirmed"),
    [record?.timeline],
  );
  const invoiceUrl = paymentEvent?.metadata?.invoiceUrl || paymentEvent?.metadata?.invoicePdfUrl || "";
  const paidQuoteAmount = Number(paymentEvent?.metadata?.amount || displayedQuote?.clientTotalAmount || displayedQuote?.totalAmount || displayedQuote?.amount || 0);
  const paidQuoteCurrency = String(paymentEvent?.metadata?.currency || displayedQuote?.currency || "USD").toUpperCase();
  const applicationsStarted = Boolean(record?.visaApplications?.length);
  const applicationSectionOpen = showApplications || applicationsStarted;

  const applyCaseMutation = useCallback((nextRecord) => {
    if (!nextRecord) return;
    setRecord((current) => ({
      ...current,
      ...nextRecord,
      visaApplications: nextRecord.visaApplications ?? current?.visaApplications ?? [],
      documentRequests: nextRecord.documentRequests ?? current?.documentRequests ?? [],
    }));
  }, []);

  const selectPartner = async (partnerId) => {
    setSelecting(partnerId);
    try {
      const { data } = await client.post(`visa-support/cases/${caseRef}/select-partner`, { partnerId });
      applyCaseMutation(data?.data);
      setPartners([]);
      await showSuccessAlert(`${data?.data?.partnerSnapshot?.companyName || "The partner"} is now reviewing your request.`, { title: "Partner selected" });
    } catch (error) {
      void showErrorAlert(error?.response?.data?.message || "Could not select this partner.");
    } finally {
      setSelecting("");
    }
  };

  const decideQuote = async (decision) => {
    const numericCounter = Number(counterAmount);
    if (decision === "countered" && (!Number.isFinite(numericCounter) || numericCounter <= 0 || numericCounter >= activeServiceFee)) {
      void showErrorAlert(`Enter a counter-offer lower than ${latestQuote?.currency || "USD"} ${activeServiceFee.toLocaleString()}.`);
      return;
    }
    setDecidingQuote(decision);
    try {
      const { data } = await client.post(`visa-support/cases/${caseRef}/quote-decision`, {
        decision,
        reason: quoteFeedback.trim(),
        counterAmount: decision === "countered" ? numericCounter : undefined,
      });
      applyCaseMutation(data?.data);
      setQuoteFeedback("");
      setCounterAmount("");
      setShowNegotiation(false);

      if (decision === "accepted") {
        setPayingQuote(true);
        try {
          const paymentResponse = await client.post(`visa-support/cases/${caseRef}/payment-link`);
          if (paymentResponse.data?.paymentLinkUrl) {
            window.location.href = paymentResponse.data.paymentLinkUrl;
            return;
          }
          setRecord(paymentResponse.data?.data || data?.data || null);
        } catch (paymentError) {
          void showErrorAlert(paymentError?.response?.data?.message || "Quote accepted, but payment could not start. Use Pay Now to continue.");
          return;
        } finally {
          setPayingQuote(false);
        }
      }

      await showSuccessAlert(
        data?.message || (decision === "countered" ? "Counter-offer sent." : decision === "cancelled" ? "Quote declined." : "Quote approved."),
      );
    } catch (error) {
      void showErrorAlert(error?.response?.data?.message || "Could not update this quote.");
    } finally {
      setDecidingQuote("");
    }
  };

  const uploadDocument = async (requestId, file) => {
    if (!ALLOWED_DOCUMENT_TYPES.has(file.type)) {
      void showErrorAlert("Upload a JPG, PNG, WEBP or PDF document.");
      return;
    }
    if (file.size > MAX_DOCUMENT_SIZE) {
      void showErrorAlert("This file is larger than 5 MB. Choose a smaller file and try again.");
      return;
    }
    setUploadingDocumentId(requestId);
    setDocumentUploadProgress((current) => ({ ...current, [requestId]: 0 }));
    try {
      const formData = new FormData();
      formData.append("document", file, file.name);
      const { data } = await client.post(`visa-support/cases/${caseRef}/document-requests/${requestId}/upload`, formData, {
        onUploadProgress: (event) => {
          if (!event.total) return;
          setDocumentUploadProgress((current) => ({ ...current, [requestId]: Math.round((event.loaded / event.total) * 100) }));
        },
      });
      applyCaseMutation(data?.data);
      await showSuccessAlert(data?.message || "Document saved as a draft. Review it before submitting.");
    } catch (error) {
      void showErrorAlert(error?.response?.data?.message || "Could not upload this document.");
    } finally {
      setUploadingDocumentId("");
      setDocumentUploadProgress((current) => {
        const next = { ...current };
        delete next[requestId];
        return next;
      });
    }
  };

  const submitDocument = async (requestId) => {
    setSubmittingDocumentId(requestId);
    try {
      const { data } = await client.post(`visa-support/cases/${caseRef}/document-requests/${requestId}/submit`);
      applyCaseMutation(data?.data);
      await showSuccessAlert(data?.message || "Document submitted to your partner.");
    } catch (error) {
      void showErrorAlert(error?.response?.data?.message || "Could not submit this document.");
    } finally {
      setSubmittingDocumentId("");
    }
  };

  const removeDocument = async (requestId) => {
    setUploadingDocumentId(requestId);
    try {
      const { data } = await client.delete(`visa-support/cases/${caseRef}/document-requests/${requestId}/upload`);
      applyCaseMutation(data?.data);
      await showSuccessAlert(data?.message || "Draft document removed.");
    } catch (error) {
      void showErrorAlert(error?.response?.data?.message || "Could not remove this draft document.");
    } finally {
      setUploadingDocumentId("");
    }
  };

  const payQuote = async () => {
    setPayingQuote(true);
    try {
      const { data } = await client.post(`visa-support/cases/${caseRef}/payment-link`, {
        returnBaseUrl: window.location.origin,
      });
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
      setShowApplications(true);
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

  const submitReview = async () => {
    if (record?.serviceReview) {
      void showErrorAlert("This review has already been submitted and cannot be changed.");
      return;
    }
    if (!reviewRating) {
      void showErrorAlert("Choose a star rating before submitting your review.");
      return;
    }
    if (reviewText.trim().length < 10) {
      void showErrorAlert("Share at least 10 characters about your experience.");
      return;
    }
    setSubmittingReview(true);
    try {
      const { data } = await client.post(`visa-support/cases/${caseRef}/review`, {
        rating: reviewRating,
        review: reviewText.trim(),
      });
      setRecord(data?.data || null);
      await showSuccessAlert(data?.message || "Your review was shared with the partner.");
    } catch (error) {
      void showErrorAlert(error?.response?.data?.message || "Could not submit your review.");
    } finally {
      setSubmittingReview(false);
    }
  };

  if (loading) {
    return <div className="flex min-h-[60vh] items-center justify-center text-slate-500">Loading your request...</div>;
  }

  if (returnedFromPayment) {
    return (
      <VisaPaymentResult
        record={record}
        invoiceUrl={invoiceUrl}
        timedOut={paymentConfirmationTimedOut}
        onRetry={() => {
          setPaymentConfirmationTimedOut(false);
          void load({ silent: true });
        }}
        onContinue={() => {
          const next = new URLSearchParams(searchParams);
          next.delete("payment");
          setSearchParams(next, { replace: true });
        }}
      />
    );
  }

  const currentStep = getCurrentStep(record);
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

          <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="flex flex-col gap-1 border-b border-slate-100 px-5 py-5 sm:flex-row sm:items-end sm:justify-between sm:px-6">
              <div>
                <h2 className="text-lg font-semibold text-slate-950">Request progress</h2>
                <p className="mt-1 text-sm text-slate-500">Track the request, payment, traveller form, documents and Visa processing in one place.</p>
              </div>
              <p className="text-sm font-semibold text-primary-blue">Step {Math.min(currentStep + 1, CASE_STEPS.length)} of {CASE_STEPS.length}</p>
            </div>
            <div className="overflow-x-auto px-5 py-6 sm:px-6">
              <ol className="flex min-w-[920px] items-start" aria-label="Visa Support progress">
                {CASE_STEPS.map((step, index) => {
                  const isComplete = index < currentStep || (record?.status === "completed" && index === currentStep);
                  const isCurrent = index === currentStep && record?.status !== "completed";
                  return (
                    <li key={step} className="relative flex min-w-0 flex-1 flex-col items-center px-2 text-center">
                      {index > 0 ? <span className={`absolute right-1/2 top-[17px] h-0.5 w-full ${index <= currentStep ? "bg-emerald-500" : "bg-slate-200"}`} aria-hidden="true" /> : null}
                      <span className={`relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold ${isCurrent ? "border-primary-blue bg-primary-blue text-white shadow-sm" : isComplete ? "border-emerald-500 bg-emerald-500 text-white" : "border-slate-200 bg-white text-slate-400"}`}>{isComplete ? <FiCheck aria-hidden="true" /> : index + 1}</span>
                      <span className={`mt-3 max-w-[112px] text-xs font-semibold leading-4 ${isCurrent ? "text-primary-blue" : isComplete ? "text-emerald-700" : "text-slate-500"}`}>{step}</span>
                      {isCurrent ? <span className="mt-1 text-[11px] font-medium text-blue-500">Current stage</span> : null}
                    </li>
                  );
                })}
              </ol>
            </div>
            <div className="px-5 pb-5 sm:px-6">
              {record?.status === "awaiting_partner" ? <DeadlineCountdown dueAt={record?.partnerResponseDueAt} title="Awaiting partner response" description="If the partner does not respond before the deadline, you can choose another partner." /> : null}
              {["accepted_awaiting_quote", "negotiating"].includes(record?.status) && record?.waitingOn === "partner" ? <DeadlineCountdown dueAt={record?.quoteDueAt} title={record?.status === "negotiating" ? "Awaiting partner response" : "Awaiting partner's quote"} description={record?.status === "negotiating" ? "Your partner is reviewing the counter-offer before this response window ends." : "If the partner does not send a quote before the deadline, you can choose another partner."} /> : null}
            </div>
          </section>

          {latestQuote ? (
            <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="flex flex-col gap-4 border-b border-sky-100 bg-[#EDF8FF] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
                <div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary-blue">Quote version {latestQuote.version}</p><h2 className="mt-1 text-2xl font-semibold">{selectedCompany}</h2><p className="mt-1 text-sm text-slate-500">Valid until {new Date(latestQuote.validUntil).toLocaleDateString("en", { day: "2-digit", month: "short", year: "numeric" })}</p>{paymentConfirmed ? <span className="mt-2 inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">Quote paid</span> : quoteStatusCopy[latestQuote.status] ? <span className={`mt-2 inline-flex rounded-full border px-3 py-1 text-xs font-medium ${quoteStatusCopy[latestQuote.status].className}`}>{quoteStatusCopy[latestQuote.status].label}</span> : null}</div>
                <div className="w-full rounded-xl bg-primary-blue px-5 py-4 text-white sm:w-auto sm:min-w-48"><p className="text-xs text-white/70">{paymentConfirmed ? "Quote amount paid" : activePartnerOffer ? "Revised total" : "Total to pay"}</p><p className="mt-1 break-words text-2xl font-semibold">{paymentConfirmed ? `${paidQuoteCurrency} ${paidQuoteAmount.toLocaleString()}` : `${displayedQuote.currency} ${(displayedQuote.clientTotalAmount ?? displayedQuote.totalAmount ?? displayedQuote.amount).toLocaleString()}`}</p></div>
              </div>
              <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-2">
                <div><h3 className="text-sm font-semibold">Fee breakdown</h3><div className="mt-3 divide-y divide-slate-100 rounded-2xl border border-slate-100 px-4 text-sm"><div className="flex justify-between py-3"><span className="text-slate-500">Professional service fee</span><span>{displayedQuote.currency} {(displayedQuote.serviceFee ?? displayedQuote.amount).toLocaleString()}</span></div><div className="flex justify-between py-3"><span className="text-slate-500">Government / embassy fee</span><span>{displayedQuote.currency} {(displayedQuote.governmentFee || 0).toLocaleString()}</span></div><div className="flex justify-between py-3"><span className="text-slate-500">Other charges</span><span>{displayedQuote.currency} {(displayedQuote.otherCharges || 0).toLocaleString()}</span></div>{displayedQuote.discount ? <div className="flex justify-between py-3 text-emerald-700"><span>Discount</span><span>− {displayedQuote.currency} {displayedQuote.discount.toLocaleString()}</span></div> : null}<div className="flex justify-between py-3"><span className="text-slate-500">Tax ({displayedQuote.taxRate || 0}%)</span><span>{displayedQuote.currency} {(displayedQuote.taxAmount || 0).toLocaleString()}</span></div>{displayedQuote.platformFeeAmount ? <div className="flex justify-between py-3"><span className="text-slate-500">WONO platform fee ({displayedQuote.platformFeePercent}%)</span><span>{displayedQuote.currency} {displayedQuote.platformFeeAmount.toLocaleString()}</span></div> : null}</div><div className="mt-4 grid gap-3 sm:grid-cols-2"><div className="rounded-2xl bg-slate-50 p-4"><p className="text-xs text-slate-400">Expected timeline</p><p className="mt-1 text-sm font-semibold">{displayedQuote.expectedTimeline}</p></div><div className="rounded-2xl bg-slate-50 p-4"><p className="text-xs text-slate-400">Payment terms</p><p className="mt-1 text-sm leading-5">{displayedQuote.paymentTerms || "Shared after approval"}</p></div></div></div>
                <div className="space-y-5"><div><h3 className="text-sm font-semibold">Included services</h3><div className="mt-3 space-y-2">{latestQuote.inclusions?.map((item) => <p key={item} className="flex items-start gap-2 text-sm text-slate-600"><FiCheck className="mt-0.5 shrink-0 text-emerald-600" />{item}</p>)}</div></div>{latestQuote.exclusions?.length ? <div><h3 className="text-sm font-semibold">Not included</h3><div className="mt-3 space-y-2">{latestQuote.exclusions.map((item) => <p key={item} className="flex items-start gap-2 text-sm text-slate-500"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-300" />{item}</p>)}</div></div> : null}{latestQuote.notes ? <div className="rounded-2xl border border-blue-100 bg-blue-50 p-4"><p className="text-xs font-semibold text-primary-blue">Partner note</p><p className="mt-2 text-sm leading-6 text-slate-600">{latestQuote.notes}</p></div> : null}</div>
              </div>
              {["quote_received", "negotiating"].includes(record?.status) && record?.waitingOn === "client" ? (
                <div className="border-t border-slate-100 bg-slate-50 p-5 sm:p-6">
                  {activePartnerOffer ? (
                    <div className="mb-5 rounded-xl border border-blue-200 bg-blue-50 p-4">
                      <p className="text-sm font-semibold text-blue-900">Your partner revised the professional service fee</p>
                      <p className="mt-1 text-sm text-blue-700">
                        New offer: {activePartnerOffer.currency} {activePartnerOffer.amount.toLocaleString()}
                        {activePartnerOffer.message ? ` · ${activePartnerOffer.message}` : ""}
                      </p>
                    </div>
                  ) : null}

                  {showNegotiation ? (
                    <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
                      <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <h3 className="text-sm font-semibold text-slate-800">Send a lower counter-offer</h3>
                          <p className="mt-1 text-xs leading-5 text-slate-500">
                            Your counter changes only the professional service fee. Government fees, taxes and platform charges are recalculated separately.
                          </p>
                        </div>
                        <p className="shrink-0 text-xs text-slate-500">Current fee: {latestQuote.currency} {activeServiceFee.toLocaleString()}</p>
                      </div>
                      <div className="mt-4 grid gap-3 md:grid-cols-[minmax(0,220px)_1fr]">
                        <label className="text-xs font-semibold text-slate-600">
                          Your offer
                          <div className="mt-2 flex min-h-11 overflow-hidden rounded-xl border border-slate-200 bg-white focus-within:border-primary-blue focus-within:ring-2 focus-within:ring-blue-100">
                            <span className="flex items-center border-r border-slate-200 px-3 text-sm text-slate-500">{latestQuote.currency}</span>
                            <input
                              type="number"
                              min="0.01"
                              max={Math.max(0.01, activeServiceFee - 0.01)}
                              step="0.01"
                              value={counterAmount}
                              onChange={(event) => setCounterAmount(event.target.value)}
                              placeholder={`Below ${activeServiceFee.toLocaleString()}`}
                              className="min-w-0 flex-1 px-3 text-sm font-normal outline-none"
                            />
                          </div>
                        </label>
                        <label className="text-xs font-semibold text-slate-600">
                          Message to partner <span className="font-normal text-slate-400">(optional)</span>
                          <input
                            value={quoteFeedback}
                            onChange={(event) => setQuoteFeedback(event.target.value)}
                            placeholder="Add context for your offer"
                            className="mt-2 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal outline-none focus:border-primary-blue focus:ring-2 focus:ring-blue-100"
                          />
                        </label>
                      </div>
                      <div className="mt-4 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                        <button type="button" disabled={Boolean(decidingQuote)} onClick={() => setShowNegotiation(false)} className="min-h-11 rounded-full border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 disabled:opacity-50">Back</button>
                        <button type="button" disabled={Boolean(decidingQuote)} onClick={() => void decideQuote("countered")} className="min-h-11 rounded-full bg-primary-blue px-6 text-sm font-semibold text-white disabled:opacity-50">{decidingQuote === "countered" ? "Sending..." : "Send Counter-offer"}</button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="text-sm font-semibold text-slate-800">Choose how you want to continue</p>
                        <p className="mt-1 text-xs leading-5 text-slate-500">Accept and pay securely, propose a lower service fee, or decline this quote.</p>
                      </div>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <button type="button" disabled={Boolean(decidingQuote) || payingQuote} onClick={() => void decideQuote("cancelled")} className="min-h-11 rounded-full border border-rose-200 bg-white px-5 text-sm font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-50">{decidingQuote === "cancelled" ? "Declining..." : "Decline"}</button>
                        <button type="button" disabled={Boolean(decidingQuote) || payingQuote} onClick={() => setShowNegotiation(true)} className="min-h-11 rounded-full border border-primary-blue bg-white px-5 text-sm font-semibold text-primary-blue hover:bg-blue-50 disabled:opacity-50">Negotiate</button>
                        <button type="button" disabled={Boolean(decidingQuote) || payingQuote} onClick={() => void decideQuote("accepted")} className="min-h-11 rounded-full bg-primary-blue px-6 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">{decidingQuote === "accepted" || payingQuote ? "Opening payment..." : "Accept & Pay"}</button>
                      </div>
                    </div>
                  )}
                </div>
              ) : null}
              {["quote_accepted", "payment_pending"].includes(record?.status) ? (
                <div className="flex flex-col gap-3 border-t border-slate-100 bg-slate-50 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm text-slate-600">Pay securely by card to confirm your Visa Support service. Your partner starts processing as soon as payment is received.</p>
                  <button type="button" disabled={payingQuote} onClick={() => void payQuote()} className="min-h-11 w-full shrink-0 rounded-full bg-emerald-600 px-6 text-sm font-semibold text-white disabled:opacity-50 sm:w-auto">{payingQuote ? "Redirecting..." : "Pay Now"}</button>
                </div>
              ) : null}
              {["payment_confirmed", "in_progress", "completed"].includes(record?.status) ? (
                <div className="flex flex-col gap-3 border-t border-emerald-100 bg-emerald-50 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm font-medium text-emerald-700">Payment received — complete the traveller forms below so your partner can begin document review.</p>
                  {invoiceUrl ? <a href={invoiceUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-full border border-emerald-300 bg-white px-4 text-sm font-semibold text-emerald-700 hover:bg-emerald-100">View payment invoice <FiExternalLink aria-hidden="true" /></a> : <span className="text-xs text-emerald-700/70">The invoice link will appear here after Stripe finishes generating it.</span>}
                </div>
              ) : null}
            </section>
          ) : null}

          {["payment_confirmed", "in_progress", "completed"].includes(record?.status) && record?.partnerSnapshot ? (
            <section className="mt-6 overflow-hidden rounded-2xl border border-blue-200 bg-white">
              <div className="flex flex-col gap-5 p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex min-w-0 items-start gap-4">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-primary-blue"><FiBriefcase size={21} aria-hidden="true" /></span>
                  <div className="min-w-0">
                    <h2 className="text-xl font-semibold text-slate-950">Your connected Visa Support partner</h2>
                    <p className="mt-1 break-words text-sm font-semibold text-slate-800">{record.partnerSnapshot.companyName || record.partnerSnapshot.fullName}</p>
                    <p className="mt-1 text-sm text-slate-500">{record.partnerSnapshot.fullName}</p>
                  </div>
                </div>
                <div className="grid min-w-0 gap-2 text-sm sm:grid-cols-2 lg:min-w-[430px]">
                  <a href={`mailto:${record.partnerSnapshot.email}`} className="flex min-h-11 min-w-0 items-center gap-2 rounded-xl border border-slate-200 px-4 text-slate-700 hover:border-blue-300 hover:bg-blue-50"><FiMail className="shrink-0 text-primary-blue" aria-hidden="true" /><span className="truncate">{record.partnerSnapshot.email || "Email unavailable"}</span></a>
                  <a href={record.partnerSnapshot.contactNumber ? `tel:${record.partnerSnapshot.contactCode || ""}${record.partnerSnapshot.contactNumber}` : undefined} className="flex min-h-11 min-w-0 items-center gap-2 rounded-xl border border-slate-200 px-4 text-slate-700 hover:border-blue-300 hover:bg-blue-50"><FiPhone className="shrink-0 text-primary-blue" aria-hidden="true" /><span className="truncate">{[record.partnerSnapshot.contactCode, record.partnerSnapshot.contactNumber].filter(Boolean).join(" ") || "Phone unavailable"}</span></a>
                </div>
              </div>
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

          {["payment_confirmed", "in_progress"].includes(record?.status) && !applicationSectionOpen ? (
            <section className="mt-6 rounded-2xl border border-blue-200 bg-blue-50 p-5 sm:p-6">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-primary-blue"><FiFile size={20} aria-hidden="true" /></span><div><h2 className="text-xl font-semibold text-slate-950">Complete your Visa application details</h2><p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600">Add the passport and travel details for every traveller. Your partner will review them and confirm the final destination-specific documents before authority submission.</p></div></div>
                <button type="button" disabled={startingApplications} onClick={() => void startApplications()} className="min-h-11 shrink-0 rounded-full bg-primary-blue px-6 text-sm font-semibold text-white transition hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-blue disabled:opacity-50">{startingApplications ? "Preparing..." : "Start Application"}</button>
              </div>
            </section>
          ) : null}

          {record?.visaApplications?.length && applicationSectionOpen ? (
            <div className="mt-6 space-y-5">
              <div><h2 className="text-2xl font-semibold text-slate-950">Visa applications</h2><p className="mt-1 text-sm text-slate-500">Complete and submit one application for each traveller.</p></div>
              {record.visaApplications.map((application, applicationIndex) => {
                const applicationDocuments = (record?.documentRequests || []).filter((document) => document.applicationRef ? document.applicationRef === application.applicationRef : applicationIndex === 0);
                const documentsContent = applicationDocuments.length ? <div><div className="mb-3"><h3 className="text-base font-semibold text-slate-900">Documents requested by your partner</h3><p className="mt-1 text-sm leading-6 text-slate-500">Upload JPG, PNG, WEBP or PDF files up to 5 MB. You can replace or remove a draft before submitting it for partner review.</p></div><div className="overflow-hidden rounded-xl border border-slate-200">{applicationDocuments.map((document) => <DocumentRequestRow key={document._id} document={document} uploading={uploadingDocumentId === document._id} uploadProgress={documentUploadProgress[document._id]} submitting={submittingDocumentId === document._id} onUpload={uploadDocument} onSubmit={submitDocument} onRemove={removeDocument} />)}</div></div> : null;
                const intakeSubmitted = application?.clientIntake?.status === "submitted";
                if (intakeSubmitted) return <VisaClientIntakeSubmitted key={`${application.applicationRef}-${application.updatedAt || "submitted"}`} application={application} documentsContent={documentsContent} />;
                return <VisaClientIntakeForm key={application.applicationRef} application={application} saving={savingApplicationRef === application.applicationRef} submitting={submittingApplicationRef === application.applicationRef} onSave={(draft, notify = true) => saveApplication(application.applicationRef, draft, notify)} onSubmit={(draft) => submitApplication(application.applicationRef, draft)} />;
              })}
            </div>
          ) : null}

          {record?.status === "completed" ? (
            <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="border-b border-amber-100 bg-amber-50 p-5 sm:p-6">
                <div className="flex items-start gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-amber-500"><FiStar size={20} aria-hidden="true" /></span>
                  <div><h2 className="text-xl font-semibold text-slate-950">Rate your partner service</h2><p className="mt-1 text-sm leading-6 text-amber-900/70">Your feedback is linked to this completed case and helps other clients choose confidently.</p></div>
                </div>
              </div>
              <div className="p-5 sm:p-6">
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Partner service rating">
                  {[1, 2, 3, 4, 5].map((rating) => (
                    <button key={rating} type="button" role="radio" disabled={Boolean(record.serviceReview)} aria-checked={reviewRating === rating} aria-label={`${rating} star${rating === 1 ? "" : "s"}`} onClick={() => setReviewRating(rating)} className={`flex h-11 w-11 items-center justify-center rounded-xl border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-blue disabled:cursor-not-allowed ${rating <= reviewRating ? "border-amber-300 bg-amber-50 text-amber-500" : "border-slate-200 bg-white text-slate-300 hover:border-amber-200 hover:text-amber-400"}`}><FiStar className={rating <= reviewRating ? "fill-current" : ""} size={20} aria-hidden="true" /></button>
                  ))}
                </div>
                <label className="mt-5 block text-sm font-semibold text-slate-800" htmlFor="partner-service-review">Tell us about your experience</label>
                <textarea id="partner-service-review" value={reviewText} disabled={Boolean(record.serviceReview)} onChange={(event) => setReviewText(event.target.value)} maxLength={1500} rows={4} placeholder="How clearly did the partner communicate, manage documents, and support your application?" className="mt-2 w-full resize-y rounded-xl border border-slate-200 px-4 py-3 text-base leading-6 text-slate-800 outline-none placeholder:text-slate-400 focus:border-primary-blue focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-50" />
                <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs text-slate-500">{reviewText.length}/1500 characters{record.serviceReview ? " · Submitted reviews cannot be changed." : ""}</p>
                  {record.serviceReview ? <span className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-5 text-sm font-semibold text-emerald-700"><FiCheckCircle /> Review submitted</span> : <button type="button" disabled={submittingReview || !reviewRating || reviewText.trim().length < 10} onClick={() => void submitReview()} className="min-h-11 rounded-full bg-primary-blue px-6 text-sm font-semibold text-white hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-blue disabled:cursor-not-allowed disabled:opacity-50">{submittingReview ? "Submitting review..." : "Submit Review"}</button>}
                </div>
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
