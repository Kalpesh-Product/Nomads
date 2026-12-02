import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { FiCheck, FiClock, FiFile, FiGlobe, FiMapPin, FiStar, FiUploadCloud } from "react-icons/fi";
import Container from "../components/Container";
import useAxiosPrivate from "../hooks/useAxiosPrivate";
import { showErrorAlert, showSuccessAlert } from "../utils/alerts";

const documentStatusCopy = {
  requested: { label: "Upload required", className: "bg-amber-50 text-amber-700 border-amber-200" },
  reupload_requested: { label: "Re-upload needed", className: "bg-rose-50 text-rose-700 border-rose-200" },
  submitted: { label: "Submitted · awaiting review", className: "bg-blue-50 text-blue-700 border-blue-200" },
  approved: { label: "Approved", className: "bg-emerald-50 text-emerald-700 border-emerald-200" },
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
    <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 last:border-b-0 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="text-sm font-medium text-slate-800">{document.name}{document.required ? <span className="ml-1 text-rose-500">*</span> : null}</p>
        <p className="mt-0.5 text-xs text-slate-400">{document.category}{document.deadline ? ` · Due ${new Date(document.deadline).toLocaleDateString("en", { day: "2-digit", month: "short", year: "numeric" })}` : ""}</p>
        {document.instructions ? <p className="mt-1 text-xs leading-5 text-slate-500">{document.instructions}</p> : null}
        {document.fileUrl ? <a href={document.fileUrl} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs text-primary-blue underline"><FiFile size={12} /> {document.fileName || "View uploaded file"}</a> : null}
        {document.status === "reupload_requested" && document.reviewNote ? <p className="mt-1 text-xs font-medium text-rose-600">{document.reviewNote}</p> : null}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <span className={`rounded-full border px-2.5 py-1 text-[10px] font-medium ${statusInfo.className}`}>{statusInfo.label}</span>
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
              className="inline-flex items-center gap-1.5 rounded-full border border-primary-blue px-3 py-1.5 text-xs font-semibold text-primary-blue transition hover:bg-primary-blue hover:text-white disabled:opacity-50"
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
  quote_accepted: ["Quote approved", "Your selected quote is confirmed. Payment instructions will follow."],
  partner_declined: ["Choose another partner", "The selected partner could not take this request. You can select another available partner."],
  partner_response_expired: ["Choose another partner", "The previous partner did not respond in time. Select another available partner to continue."],
};

const formatRemainingTime = (dueAt, now) => {
  const remaining = new Date(dueAt).getTime() - now;
  if (!Number.isFinite(remaining) || remaining <= 0) return "Response window ended";
  const hours = Math.floor(remaining / 3_600_000);
  const minutes = Math.floor((remaining % 3_600_000) / 60_000);
  return `${hours}h ${minutes}m remaining`;
};

const PartnerResponseCountdown = ({ dueAt }) => {
  const [now, setNow] = useState(0);

  useEffect(() => {
    const initialTimer = window.setTimeout(() => setNow(Date.now()), 0);
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(timer);
    };
  }, []);

  if (!dueAt) return null;
  return (
    <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-amber-700">Partner response window</p>
        <p className="mt-1 text-sm text-slate-600">If the partner does not respond before the deadline, you can choose another partner.</p>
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

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await client.get(`visa-support/cases/${caseRef}`);
      setRecord(data?.data || null);
      if (["partner_selection", "partner_declined", "partner_response_expired"].includes(data?.data?.status)) {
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

  const selectedCompany = record?.partnerSnapshot?.companyName || "your selected partner";
  const copy = useMemo(() => statusCopy[record?.status] || ["Visa Support request", "Track each step of your request here."], [record?.status]);
  const latestQuote = record?.quoteVersions?.at?.(-1) || record?.quoteVersions?.[record?.quoteVersions?.length - 1];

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

  if (loading) return <div className="flex min-h-[60vh] items-center justify-center font-play text-gray-500">Loading your request...</div>;

  return (
    <div className="min-h-screen bg-[#F7FAFC] py-10 font-play text-slate-900">
      <Container padding={false}>
        <div className="mx-auto max-w-6xl px-4 md:px-8">
          <div className="overflow-hidden rounded-3xl border border-blue-100 bg-white shadow-[0_18px_45px_rgba(15,76,129,0.08)]">
            <div className="bg-gradient-to-r from-[#EAF7FF] via-white to-[#F2F8FF] px-6 py-8 md:px-10">
              <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
                <div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary-blue">Visa Support · {record?.caseRef}</p><h1 className="mt-2 text-3xl font-semibold md:text-4xl">{copy[0]}</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">{record?.status === "awaiting_partner" ? `${selectedCompany} is reviewing your request.` : copy[1]}</p></div>
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-primary-blue text-white shadow-lg"><FiClock size={27} /></div>
              </div>
              <div className="mt-6 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-5">
                <div className="rounded-2xl border border-white bg-white/80 p-4"><span className="text-xs text-slate-400">Visa type</span><p className="mt-1 font-semibold">{record?.requestDetails?.visaType || "—"}</p></div>
                <div className="rounded-2xl border border-white bg-white/80 p-4"><span className="text-xs text-slate-400">Destination</span><p className="mt-1 font-semibold">{[record?.requestDetails?.destinationCountry, record?.requestDetails?.destinationState].filter(Boolean).join(" · ") || "—"}</p></div>
                <div className="rounded-2xl border border-white bg-white/80 p-4"><span className="text-xs text-slate-400">Travel date</span><p className="mt-1 font-semibold">{record?.requestDetails?.travelDate ? new Date(record.requestDetails.travelDate).toLocaleDateString("en", { day: "2-digit", month: "short", year: "numeric" }) : "—"}</p></div>
                <div className="rounded-2xl border border-white bg-white/80 p-4"><span className="text-xs text-slate-400">People travelling</span><p className="mt-1 font-semibold">{record?.requestDetails?.travellers || "—"}</p></div>
                <div className="rounded-2xl border border-white bg-white/80 p-4"><span className="text-xs text-slate-400">Current status</span><p className="mt-1 font-semibold capitalize">{String(record?.status || "").replaceAll("_", " ")}</p></div>
              </div>
              {record?.status === "awaiting_partner" ? <PartnerResponseCountdown dueAt={record?.partnerResponseDueAt} /> : null}
            </div>
          </div>

          {latestQuote ? (
            <section className="mt-8 overflow-hidden rounded-3xl border border-blue-100 bg-white shadow-[0_18px_45px_rgba(15,76,129,0.06)]">
              <div className="flex flex-col gap-4 border-b border-blue-100 bg-gradient-to-r from-blue-50 to-cyan-50 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
                <div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary-blue">Quote version {latestQuote.version}</p><h2 className="mt-1 text-2xl font-semibold">{selectedCompany}</h2><p className="mt-1 text-sm text-slate-500">Valid until {new Date(latestQuote.validUntil).toLocaleDateString("en", { day: "2-digit", month: "short", year: "numeric" })}</p>{quoteStatusCopy[latestQuote.status] ? <span className={`mt-2 inline-flex rounded-full border px-3 py-1 text-xs font-medium ${quoteStatusCopy[latestQuote.status].className}`}>{quoteStatusCopy[latestQuote.status].label}</span> : null}</div>
                <div className="rounded-2xl bg-primary-blue px-5 py-3 text-white"><p className="text-xs text-white/70">Total quote</p><p className="mt-1 text-2xl font-semibold">{latestQuote.currency} {(latestQuote.totalAmount ?? latestQuote.amount).toLocaleString()}</p></div>
              </div>
              <div className="grid gap-6 p-6 lg:grid-cols-2">
                <div><h3 className="text-sm font-semibold">Fee breakdown</h3><div className="mt-3 divide-y divide-slate-100 rounded-2xl border border-slate-100 px-4 text-sm"><div className="flex justify-between py-3"><span className="text-slate-500">Professional service fee</span><span>{latestQuote.currency} {(latestQuote.serviceFee ?? latestQuote.amount).toLocaleString()}</span></div><div className="flex justify-between py-3"><span className="text-slate-500">Government / embassy fee</span><span>{latestQuote.currency} {(latestQuote.governmentFee || 0).toLocaleString()}</span></div><div className="flex justify-between py-3"><span className="text-slate-500">Other charges</span><span>{latestQuote.currency} {(latestQuote.otherCharges || 0).toLocaleString()}</span></div>{latestQuote.discount ? <div className="flex justify-between py-3 text-emerald-700"><span>Discount</span><span>− {latestQuote.currency} {latestQuote.discount.toLocaleString()}</span></div> : null}<div className="flex justify-between py-3"><span className="text-slate-500">Tax ({latestQuote.taxRate || 0}%)</span><span>{latestQuote.currency} {(latestQuote.taxAmount || 0).toLocaleString()}</span></div></div><div className="mt-4 grid gap-3 sm:grid-cols-2"><div className="rounded-2xl bg-slate-50 p-4"><p className="text-xs text-slate-400">Expected timeline</p><p className="mt-1 text-sm font-semibold">{latestQuote.expectedTimeline}</p></div><div className="rounded-2xl bg-slate-50 p-4"><p className="text-xs text-slate-400">Payment terms</p><p className="mt-1 text-sm leading-5">{latestQuote.paymentTerms || "Shared after approval"}</p></div></div></div>
                <div className="space-y-5"><div><h3 className="text-sm font-semibold">Included services</h3><div className="mt-3 space-y-2">{latestQuote.inclusions?.map((item) => <p key={item} className="flex items-start gap-2 text-sm text-slate-600"><FiCheck className="mt-0.5 shrink-0 text-emerald-600" />{item}</p>)}</div></div>{latestQuote.exclusions?.length ? <div><h3 className="text-sm font-semibold">Not included</h3><div className="mt-3 space-y-2">{latestQuote.exclusions.map((item) => <p key={item} className="flex items-start gap-2 text-sm text-slate-500"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-300" />{item}</p>)}</div></div> : null}{latestQuote.notes ? <div className="rounded-2xl border border-blue-100 bg-blue-50 p-4"><p className="text-xs font-semibold text-primary-blue">Partner note</p><p className="mt-2 text-sm leading-6 text-slate-600">{latestQuote.notes}</p></div> : null}</div>
              </div>
              {record?.status === "quote_received" ? <div className="border-t border-slate-100 bg-slate-50 px-6 py-5"><label className="text-xs font-semibold text-slate-600">Need a change?<textarea value={quoteFeedback} onChange={(event) => setQuoteFeedback(event.target.value)} placeholder="Describe the changes you need before asking for a revised quote." className="mt-2 min-h-20 w-full rounded-2xl border border-slate-200 bg-white p-3 text-sm font-normal outline-none focus:border-primary-blue" /></label><div className="mt-4 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"><button type="button" disabled={Boolean(decidingQuote)} onClick={() => void decideQuote("declined")} className="rounded-full border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 disabled:opacity-50">{decidingQuote === "declined" ? "Sending..." : "Request Revision"}</button><button type="button" disabled={Boolean(decidingQuote)} onClick={() => void decideQuote("accepted")} className="rounded-full bg-primary-blue px-6 py-3 text-sm font-semibold text-white disabled:opacity-50">{decidingQuote === "accepted" ? "Approving..." : "Approve Quote"}</button></div></div> : null}
            </section>
          ) : null}

          {record?.documentRequests?.length ? (
            <section className="mt-8 overflow-hidden rounded-3xl border border-blue-100 bg-white shadow-[0_18px_45px_rgba(15,76,129,0.06)]">
              <div className="border-b border-blue-100 bg-gradient-to-r from-blue-50 to-cyan-50 px-6 py-5">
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

          {partners.length ? <section className="mt-8"><div className="mb-5"><h2 className="text-2xl font-semibold">Available partners</h2><p className="mt-1 text-sm text-slate-500">Matched using the destination and services in your request.</p></div><div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{partners.map((partner) => <article key={partner.id} className="flex flex-col rounded-3xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:border-blue-200 hover:shadow-xl"><div className="flex items-start justify-between gap-4"><div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-2xl bg-blue-50 text-xl font-semibold text-primary-blue">{partner.companyLogo?.url ? <img src={partner.companyLogo.url} alt="" className="h-full w-full object-cover" /> : partner.companyName?.charAt(0)}</div><div className="flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700"><FiStar /> {partner.rating || "New"}</div></div><h3 className="mt-5 text-xl font-semibold">{partner.companyName}</h3><p className="mt-1 text-sm text-slate-500">{partner.fullName}</p><div className="mt-4 space-y-2 text-sm text-slate-600"><p className="flex items-center gap-2"><FiMapPin className="text-primary-blue" /> {[partner.city, partner.state, partner.country].filter(Boolean).join(", ") || "Global support"}</p><p className="flex items-center gap-2"><FiGlobe className="text-primary-blue" /> {partner.marketsServed?.slice(0, 2).join(", ") || "Multiple destinations"}</p><p className="flex items-center gap-2"><FiCheck className="text-emerald-600" /> {partner.leadsClosed || 0} cases supported</p></div><button type="button" disabled={Boolean(selecting)} onClick={() => void selectPartner(partner.id)} className="mt-6 rounded-full bg-black px-5 py-3 text-sm font-semibold text-white transition hover:bg-primary-blue disabled:opacity-50">{selecting === partner.id ? "Sending request..." : "Choose Partner"}</button></article>)}</div></section> : null}

          {!partners.length && ["partner_selection", "partner_declined", "partner_response_expired"].includes(record?.status) ? <div className="mt-8 rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center"><h2 className="text-xl font-semibold">No matching partner is available yet</h2><p className="mt-2 text-sm text-slate-500">The WONO team can still review your request and help find suitable coverage.</p></div> : null}
        </div>
      </Container>
    </div>
  );
};

export default AiVisaSupportCase;
