import React, { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import {
  HiArrowRight,
  HiOutlineCheckCircle,
  HiOutlineClock,
  HiOutlineDocumentText,
  HiOutlineGlobeAlt,
  HiOutlineLocationMarker,
  HiOutlinePlus,
  HiOutlineRefresh,
  HiOutlineUserGroup,
  HiOutlineViewGrid,
} from "react-icons/hi";
import Container from "../components/Container";
import useAuth from "../hooks/useAuth";
import useAxiosPrivate from "../hooks/useAxiosPrivate";

const SERVICE_CONFIG = {
  visaPartner: {
    label: "Visa Support",
    shortLabel: "Visa",
    startPath: "/visa-support",
    gradient: "from-sky-500 to-blue-600",
    soft: "bg-sky-50 text-sky-700",
  },
  companySetupPartner: {
    label: "Company Setup",
    shortLabel: "Company Setup",
    startPath: "/new-company-setup",
    gradient: "from-cyan-500 to-teal-600",
    soft: "bg-cyan-50 text-cyan-700",
  },
  activationSupportPartner: {
    label: "Activation Support",
    shortLabel: "Activation",
    startPath: "/overall-activation-support",
    gradient: "from-orange-500 to-rose-500",
    soft: "bg-orange-50 text-orange-700",
  },
  consultationSupportPartner: {
    label: "Consultation Support",
    shortLabel: "Consultation",
    startPath: "/consultation",
    gradient: "from-violet-500 to-purple-600",
    soft: "bg-violet-50 text-violet-700",
  },
  workationPartner: {
    label: "Workation Support",
    shortLabel: "Workation",
    startPath: "/workation",
    gradient: "from-emerald-500 to-green-600",
    soft: "bg-emerald-50 text-emerald-700",
  },
};

const STATUS_CONFIG = {
  partner_selection: { label: "Select Partner", tone: "border-sky-200 bg-sky-50 text-sky-700", waiting: "Your action" },
  awaiting_partner: { label: "Awaiting Partner", tone: "border-amber-200 bg-amber-50 text-amber-700", waiting: "Partner review" },
  partner_declined: { label: "Choose Again", tone: "border-rose-200 bg-rose-50 text-rose-700", waiting: "Your action" },
  partner_response_expired: { label: "Response Expired", tone: "border-rose-200 bg-rose-50 text-rose-700", waiting: "Choose another partner" },
  accepted_awaiting_quote: { label: "Quote in Progress", tone: "border-blue-200 bg-blue-50 text-blue-700", waiting: "Partner quote" },
  quote_received: { label: "Quote Received", tone: "border-violet-200 bg-violet-50 text-violet-700", waiting: "Your review" },
  negotiating: { label: "Negotiation", tone: "border-violet-200 bg-violet-50 text-violet-700", waiting: "In discussion" },
  quote_declined: { label: "Quote Declined", tone: "border-rose-200 bg-rose-50 text-rose-700", waiting: "Closed" },
  quote_accepted: { label: "Quote Approved", tone: "border-emerald-200 bg-emerald-50 text-emerald-700", waiting: "Payment" },
  payment_pending: { label: "Payment Pending", tone: "border-amber-200 bg-amber-50 text-amber-700", waiting: "Your payment" },
  payment_confirmed: { label: "Payment Confirmed", tone: "border-emerald-200 bg-emerald-50 text-emerald-700", waiting: "Partner" },
  in_progress: { label: "In Progress", tone: "border-blue-200 bg-blue-50 text-blue-700", waiting: "Partner" },
  completed: { label: "Completed", tone: "border-emerald-200 bg-emerald-50 text-emerald-700", waiting: "Completed" },
  cancelled: { label: "Cancelled", tone: "border-slate-200 bg-slate-50 text-slate-600", waiting: "Closed" },
};

const REQUEST_FLOW_STEPS = [
  {
    label: "Select a service",
    description: "Tell us what support you need.",
    icon: HiOutlineDocumentText,
  },
  {
    label: "Choose a partner",
    description: "Compare matching verified partners.",
    icon: HiOutlineUserGroup,
  },
  {
    label: "Review and track",
    description: "Follow quotes, payments, and progress.",
    icon: HiOutlineCheckCircle,
  },
];

const formatDate = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString("en", { day: "2-digit", month: "short", year: "numeric" });
};

const requestDestination = (request) =>
  [request.requestDetails?.destinationCountry, request.requestDetails?.destinationState]
    .filter(Boolean)
    .join(" · ") || "Destination not added";

const StatusChip = ({ status }) => {
  const config = STATUS_CONFIG[status] || {
    label: String(status || "Pending").replaceAll("_", " "),
    tone: "border-slate-200 bg-slate-50 text-slate-600",
  };
  return (
    <span className={`inline-flex rounded-full border px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.06em] ${config.tone}`}>
      {config.label}
    </span>
  );
};

const AiValueAddedRequests = () => {
  const navigate = useNavigate();
  const axiosPrivate = useAxiosPrivate();
  const { auth } = useAuth();
  const [serviceFilter, setServiceFilter] = useState("all");

  useEffect(() => {
    if (!auth?.user) {
      navigate("/login", {
        replace: true,
        state: { redirectTo: "/value-added-requests" },
      });
    }
  }, [auth?.user, navigate]);

  const { data: requests = [], isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["myPartnerServiceCases", auth?.user?._id || auth?.user?.id],
    queryFn: async () => {
      const response = await axiosPrivate.get("visa-support/cases");
      return Array.isArray(response.data?.data) ? response.data.data : [];
    },
    enabled: Boolean(auth?.user),
    staleTime: 30_000,
  });

  const visibleRequests = useMemo(
    () => serviceFilter === "all" ? requests : requests.filter((request) => request.service === serviceFilter),
    [requests, serviceFilter],
  );

  if (!auth?.user) return null;

  const needingAction = requests.filter((request) =>
    ["partner_selection", "partner_declined", "partner_response_expired", "quote_received", "payment_pending"].includes(request.status),
  ).length;
  const active = requests.filter((request) =>
    ["awaiting_partner", "accepted_awaiting_quote", "quote_received", "negotiating", "quote_accepted", "payment_pending", "payment_confirmed", "in_progress"].includes(request.status),
  ).length;
  const completed = requests.filter((request) => request.status === "completed").length;
  const firstName = auth.user.fullName?.split(" ")?.[0] || "there";

  const openRequest = (request) => {
    if (request.service === "visaPartner") {
      navigate(`/visa-support/case/${request.caseRef}`);
      return;
    }
    navigate(SERVICE_CONFIG[request.service]?.startPath || "/value-added-requests");
  };

  return (
    <main className="w-full text-slate-900">
      <Container padding={false} className="w-full">
      <div className="mt-6 pb-10">
          <section className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(360px,0.8fr)]">
            <div className="relative overflow-hidden rounded-2xl border border-sky-200 bg-[#EDF8FF] p-5 sm:p-7">
              <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-sky-200/45" />
              <div className="relative flex h-full flex-col">
                <div className="flex items-center gap-3 sm:gap-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-primary-blue ring-1 ring-sky-100">
                    <HiOutlineViewGrid size={22} aria-hidden="true" />
                  </div>
                  <h1 className="text-2xl font-bold text-slate-950 sm:text-3xl">Value Added Requests</h1>
                </div>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 sm:text-base">
                  Hi {firstName}, track partner selection, quotes, payments, and service progress from one clear workspace.
                </p>
                <div className="mt-5 flex flex-wrap gap-2">
                {Object.entries(SERVICE_CONFIG).map(([service, config]) => (
                  <button
                    key={service}
                    type="button"
                    onClick={() => navigate(config.startPath)}
                    className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-primary-blue hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-blue focus-visible:ring-offset-2"
                  >
                    <HiOutlinePlus size={15} /> {config.shortLabel}
                  </button>
                ))}
              </div>
                <div className="mt-auto pt-8">
                  <p className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">How your request moves</p>
                  <div className="mt-3 grid gap-4 border-t border-sky-200 pt-4 sm:grid-cols-3 sm:gap-0">
                    {REQUEST_FLOW_STEPS.map(({ label, description, icon }, index) => (
                      <div key={label} className={`flex items-start gap-3 sm:px-4 ${index === 0 ? "sm:pl-0" : ""} ${index < REQUEST_FLOW_STEPS.length - 1 ? "sm:border-r sm:border-sky-200" : "sm:pr-0"}`}>
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-primary-blue ring-1 ring-sky-100">
                          {React.createElement(icon, { size: 18, "aria-hidden": true })}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-800">{label}</p>
                          <p className="mt-1 text-xs leading-5 text-slate-500">{description}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:gap-4">
            {[
              ["Total Requests", requests.length, "Across all services", HiOutlineViewGrid, "bg-sky-50 text-sky-700"],
              ["Needs Action", needingAction, "Waiting for your response", HiOutlineClock, "bg-amber-50 text-amber-700"],
              ["Active", active, "Currently moving forward", HiOutlineRefresh, "bg-blue-50 text-blue-700"],
              ["Completed", completed, "Successfully finished", HiOutlineCheckCircle, "bg-emerald-50 text-emerald-700"],
            ].map(([label, value, helper, Icon, tone]) => (
              <div key={label} className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${tone}`}>{React.createElement(Icon, { size: 20, "aria-hidden": true })}</div>
                <p className="mt-3 text-2xl font-bold text-slate-950">{value}</p>
                <p className="mt-1 text-xs font-semibold text-slate-500">{label}</p>
                <p className="mt-1 text-[11px] leading-4 text-slate-400">{helper}</p>
              </div>
            ))}
          </div>
          </section>

          <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="flex flex-col gap-4 border-b border-slate-200 p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
            <div><h2 className="text-xl font-semibold text-slate-950">My Requests</h2><p className="mt-1 text-sm text-slate-500">Open a request to see its current step and the action required from you.</p></div>
            {/* <button type="button" onClick={() => void refetch()} disabled={isFetching} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-slate-200 px-4 text-sm font-semibold text-slate-600 transition hover:border-primary-blue hover:text-primary-blue focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-blue disabled:opacity-50 sm:w-auto"><HiOutlineRefresh className={isFetching ? "animate-spin" : ""} aria-hidden="true" />{isFetching ? "Refreshing" : "Refresh"}</button> */}
          </div>
          <div className="flex flex-wrap gap-2 border-b border-slate-100 px-5 py-4 sm:px-6">
              <button type="button" onClick={() => setServiceFilter("all")} aria-pressed={serviceFilter === "all"} className={`min-h-10 whitespace-nowrap rounded-full px-4 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-blue ${serviceFilter === "all" ? "bg-primary-blue text-white" : "border border-slate-200 text-slate-600 hover:border-sky-300"}`}>All ({requests.length})</button>
              {Object.entries(SERVICE_CONFIG).map(([service, config]) => (
                <button key={service} type="button" onClick={() => setServiceFilter(service)} aria-pressed={serviceFilter === service} className={`min-h-10 whitespace-nowrap rounded-full px-4 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-blue ${serviceFilter === service ? "bg-primary-blue text-white" : "border border-slate-200 text-slate-600 hover:border-sky-300"}`}>{config.shortLabel} ({requests.filter((request) => request.service === service).length})</button>
              ))}
          </div>

          <div className="p-4 sm:p-6">
            {isLoading ? (
              <div className="rounded-lg border border-dotted p-10 text-center text-sm text-black/50">Loading your service requests...</div>
            ) : isError ? (
              <div className="rounded-lg border border-dotted border-rose-200 bg-rose-50 p-10 text-center text-sm text-rose-600">Could not load your requests. Please refresh and try again.</div>
            ) : visibleRequests.length ? (
              <div className="grid gap-4 xl:grid-cols-2">
                {visibleRequests.map((request) => {
                  const service = SERVICE_CONFIG[request.service] || SERVICE_CONFIG.visaPartner;
                  const status = STATUS_CONFIG[request.status] || { waiting: "In review" };
                  const partnerName = request.partnerSnapshot?.companyName;
                  const actionLabel = ["partner_selection", "partner_declined", "partner_response_expired"].includes(request.status)
                    ? "Select Partner"
                    : request.status === "quote_received"
                      ? "Review Quote"
                      : "View Request";

                  return (
                    <article key={request._id || request.caseRef} className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-sky-300 sm:p-6">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                          <div><span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${service.soft}`}>{service.label}</span><h3 className="mt-3 text-lg font-bold text-slate-950">{request.caseRef}</h3><p className="mt-1 text-xs text-slate-400">Updated {formatDate(request.updatedAt || request.createdAt)}</p></div>
                          <StatusChip status={request.status} />
                        </div>
                        <dl className="mt-5 grid gap-4 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-2">
                          <div><dt className="text-xs text-slate-400">Destination</dt><dd className="mt-1 flex items-start gap-1.5 font-semibold text-slate-700"><HiOutlineLocationMarker className="mt-0.5 shrink-0 text-primary-blue" aria-hidden="true" /> <span className="break-words">{requestDestination(request)}</span></dd></div>
                          <div><dt className="text-xs text-slate-400">Visa / Service type</dt><dd className="mt-1 break-words font-semibold text-slate-700">{request.requestDetails?.visaType || service.label}</dd></div>
                          <div><dt className="text-xs text-slate-400">Partner</dt><dd className="mt-1 break-words font-semibold text-slate-700">{partnerName || "Not selected"}</dd></div>
                          <div><dt className="text-xs text-slate-400">Waiting on</dt><dd className="mt-1 font-semibold text-slate-700">{status.waiting}</dd></div>
                        </dl>
                        <div className="mt-5 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between"><p className="text-sm text-slate-500">Next: {actionLabel}</p><button type="button" onClick={() => openRequest(request)} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-slate-950 px-5 text-sm font-semibold text-white transition hover:bg-primary-blue focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-blue focus-visible:ring-offset-2 sm:w-auto">{actionLabel}<HiArrowRight size={15} aria-hidden="true" /></button></div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-lg border border-dotted p-10 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-sky-50 text-primary-blue"><HiOutlineGlobeAlt size={24} /></div>
                <h3 className="mt-4 text-lg font-semibold text-black">No service requests yet</h3>
                <p className="mx-auto mt-2 max-w-md text-sm text-black/50">Start with Visa Support or choose another Value Added Service. Your requests will appear here after submission.</p>
                <button type="button" onClick={() => navigate("/visa-support")} className="mt-5 inline-flex items-center gap-2 rounded-full bg-primary-blue px-5 py-2.5 text-xs font-semibold text-white"><HiOutlinePlus size={15} /> Start Visa Support</button>
              </div>
            )}
          </div>
          </section>
      </div>
      </Container>
    </main>
  );
};

export default AiValueAddedRequests;
