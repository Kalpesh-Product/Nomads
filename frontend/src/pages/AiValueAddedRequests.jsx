import React, { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import {
  HiArrowRight,
  HiOutlineCheckCircle,
  HiOutlineClock,
  HiOutlineGlobeAlt,
  HiOutlineLocationMarker,
  HiOutlinePlus,
  HiOutlineRefresh,
  HiOutlineViewGrid,
} from "react-icons/hi";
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
    <main className="mx-auto w-full max-w-[80rem] px-4 py-2 md:px-8 lg:px-8">
      <div className="mt-6 border-t border-black/10 pt-6">
        <section className="grid gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(320px,0.8fr)]">
          <div className="relative overflow-hidden rounded-lg border border-sky-100 bg-white p-6 shadow-[0_16px_45px_rgba(15,23,42,0.07)]">
            <div className="absolute right-0 top-0 h-40 w-40 rounded-bl-full bg-sky-100/70" />
            <div className="relative z-10 max-w-3xl">
              <span className="inline-flex items-center gap-2 rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold text-primary-blue">
                <HiOutlineViewGrid size={15} /> Value Added Services
              </span>
              <h1 className="mt-4 text-2xl font-bold text-black md:text-3xl">
                Your service requests, {firstName}
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-black/65">
                Choose a partner, follow confirmations, review upcoming quotes, and track every service request from one place.
              </p>
              <div className="mt-6 flex flex-wrap gap-2">
                {Object.entries(SERVICE_CONFIG).map(([service, config]) => (
                  <button
                    key={service}
                    type="button"
                    onClick={() => navigate(config.startPath)}
                    className="inline-flex items-center gap-2 rounded-full bg-primary-blue px-4 py-2 text-xs font-semibold text-white transition hover:bg-sky-500"
                  >
                    <HiOutlinePlus size={15} /> {config.shortLabel}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-2">
            {[
              ["Total Requests", requests.length, HiOutlineViewGrid, "bg-sky-50 text-sky-700"],
              ["Needs Action", needingAction, HiOutlineClock, "bg-amber-50 text-amber-700"],
              ["Active", active, HiOutlineRefresh, "bg-blue-50 text-blue-700"],
              ["Completed", completed, HiOutlineCheckCircle, "bg-emerald-50 text-emerald-700"],
            ].map(([label, value, Icon, tone]) => (
              <div key={label} className="rounded-lg border border-black/10 bg-white p-4 shadow-[0_12px_34px_rgba(15,23,42,0.05)]">
                <div className={`flex h-10 w-10 items-center justify-center rounded-full ${tone}`}>{React.createElement(Icon, { size: 20 })}</div>
                <p className="mt-4 text-2xl font-bold text-black">{value}</p>
                <p className="mt-1 text-[11px] font-semibold uppercase tracking-wide text-black/45">{label}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-6 rounded-lg border border-black/10 bg-white shadow-[0_12px_34px_rgba(15,23,42,0.05)]">
          <div className="flex flex-col gap-4 border-b border-black/10 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div><h2 className="text-lg font-semibold text-black">My Requests</h2><p className="mt-1 text-xs text-black/55">Open a request to select a partner or continue its current step.</p></div>
            <div className="flex max-w-full gap-2 overflow-x-auto pb-1">
              <button type="button" onClick={() => setServiceFilter("all")} className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold ${serviceFilter === "all" ? "bg-primary-blue text-white" : "border border-black/10 text-black/60"}`}>All</button>
              {Object.entries(SERVICE_CONFIG).map(([service, config]) => (
                <button key={service} type="button" onClick={() => setServiceFilter(service)} className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold ${serviceFilter === service ? "bg-primary-blue text-white" : "border border-black/10 text-black/60"}`}>{config.shortLabel}</button>
              ))}
              <button type="button" onClick={() => void refetch()} disabled={isFetching} aria-label="Refresh requests" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-black/10 text-black/50 hover:text-primary-blue disabled:opacity-50"><HiOutlineRefresh className={isFetching ? "animate-spin" : ""} /></button>
            </div>
          </div>

          <div className="p-5">
            {isLoading ? (
              <div className="rounded-lg border border-dotted p-10 text-center text-sm text-black/50">Loading your service requests...</div>
            ) : isError ? (
              <div className="rounded-lg border border-dotted border-rose-200 bg-rose-50 p-10 text-center text-sm text-rose-600">Could not load your requests. Please refresh and try again.</div>
            ) : visibleRequests.length ? (
              <div className="grid gap-4 lg:grid-cols-2">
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
                    <article key={request._id || request.caseRef} className="overflow-hidden rounded-lg border border-black/10 bg-white transition hover:-translate-y-0.5 hover:border-sky-200 hover:shadow-lg">
                      <div className={`h-1.5 bg-gradient-to-r ${service.gradient}`} />
                      <div className="p-5">
                        <div className="flex items-start justify-between gap-4">
                          <div><p className="text-xs font-semibold uppercase tracking-wide text-black/45">{service.label}</p><h3 className="mt-1 text-base font-bold text-black">{request.caseRef}</h3></div>
                          <StatusChip status={request.status} />
                        </div>
                        <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3 text-xs">
                          <div><p className="text-black/40">Destination</p><p className="mt-1 flex items-center gap-1 font-semibold text-black/75"><HiOutlineLocationMarker className="shrink-0 text-primary-blue" /> <span className="truncate">{requestDestination(request)}</span></p></div>
                          <div><p className="text-black/40">Visa / Service type</p><p className="mt-1 truncate font-semibold text-black/75">{request.requestDetails?.visaType || service.label}</p></div>
                          <div><p className="text-black/40">Partner</p><p className="mt-1 truncate font-semibold text-black/75">{partnerName || "Not selected"}</p></div>
                          <div><p className="text-black/40">Waiting on</p><p className="mt-1 font-semibold text-black/75">{status.waiting}</p></div>
                        </div>
                        <div className="mt-4 flex items-center justify-between gap-3"><p className="text-xs text-black/45">Updated {formatDate(request.updatedAt || request.createdAt)}</p><button type="button" onClick={() => openRequest(request)} className="inline-flex items-center gap-1.5 rounded-full bg-black px-4 py-2 text-xs font-semibold text-white transition hover:bg-primary-blue">{actionLabel}<HiArrowRight size={14} /></button></div>
                      </div>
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
    </main>
  );
};

export default AiValueAddedRequests;
