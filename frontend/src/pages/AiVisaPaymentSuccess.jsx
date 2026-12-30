import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  FiAlertTriangle,
  FiCheckCircle,
  FiExternalLink,
  FiLoader,
} from "react-icons/fi";
import Container from "../components/Container";
import useAxiosPrivate from "../hooks/useAxiosPrivate";

const CONFIRMED_STATUSES = new Set(["payment_confirmed", "in_progress", "completed"]);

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

const AiVisaPaymentSuccess = () => {
  const { caseRef = "" } = useParams();
  const navigate = useNavigate();
  const client = useAxiosPrivate();
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [timedOut, setTimedOut] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const { data } = await client.get(`visa-support/cases/${caseRef}`);
      setRecord(data?.data || null);
      setError("");
    } catch (requestError) {
      setError(requestError?.response?.data?.message || "Could not load the payment status.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, [caseRef, client]);

  useEffect(() => {
    void load();
  }, [load]);

  const confirmed = CONFIRMED_STATUSES.has(record?.status);

  useEffect(() => {
    if (!record || confirmed || timedOut) return undefined;
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      if (Date.now() - startedAt >= 90_000) {
        setTimedOut(true);
        window.clearInterval(timer);
        return;
      }
      void load({ silent: true });
    }, 2_500);
    return () => window.clearInterval(timer);
  }, [confirmed, load, record, timedOut]);

  const paymentEvent = useMemo(
    () => [...(record?.timeline || [])].reverse().find((event) => event.event === "payment_confirmed"),
    [record?.timeline],
  );
  const acceptedQuote = record?.quoteVersions?.find(
    (quote) => String(quote._id) === String(record?.acceptedQuoteVersionId),
  ) || record?.quoteVersions?.at?.(-1);
  const amount = paymentEvent?.metadata?.amount ?? acceptedQuote?.clientTotalAmount;
  const currency = paymentEvent?.metadata?.currency ?? acceptedQuote?.currency ?? "USD";
  const invoiceUrl = paymentEvent?.metadata?.invoiceUrl || paymentEvent?.metadata?.invoicePdfUrl || "";

  if (loading) {
    return <div className="flex min-h-[70vh] items-center justify-center text-sm text-slate-500">Loading payment status...</div>;
  }

  return (
    <main className="w-full text-slate-900">
      <Container padding={false} className="w-full">
        <div className="flex min-h-[70vh] items-center justify-center px-4 py-10">
          <section className="w-full max-w-2xl overflow-hidden rounded-2xl border border-sky-200 bg-white shadow-[0_18px_45px_rgba(30,61,115,0.12)]">
            <div className={`px-6 py-9 text-center sm:px-10 ${confirmed ? "bg-emerald-50" : timedOut || error ? "bg-amber-50" : "bg-[#EDF8FF]"}`}>
              <span className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-white ${confirmed ? "text-emerald-600" : timedOut || error ? "text-amber-600" : "text-primary-blue"}`}>
                {confirmed ? <FiCheckCircle size={34} aria-hidden="true" /> : timedOut || error ? <FiAlertTriangle size={32} aria-hidden="true" /> : <FiLoader size={32} className="animate-spin" aria-hidden="true" />}
              </span>
              <h1 className="mt-5 text-2xl font-bold text-slate-950 sm:text-3xl">
                {confirmed ? "Payment successful" : timedOut || error ? "Payment confirmation is taking longer" : "Confirming your payment"}
              </h1>
              <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-slate-600 sm:text-base">
                {confirmed
                  ? "Your Visa Support service is active. Continue to your case to complete the traveller application details."
                  : error || "We are waiting for secure confirmation from the payment provider. This usually takes only a few seconds."}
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
                    <p className="mt-1 text-blue-800">Complete the traveller application details. Your partner will review them and send the required document checklist for secure upload.</p>
                  </div>
                  <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                    {invoiceUrl ? <a href={invoiceUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-primary-blue bg-white px-5 text-sm font-semibold text-primary-blue hover:bg-blue-50">View invoice <FiExternalLink aria-hidden="true" /></a> : null}
                    <button type="button" onClick={() => navigate(`/visa-support/case/${caseRef}`, { replace: true })} className="min-h-11 rounded-full bg-primary-blue px-6 text-sm font-semibold text-white hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-blue">Continue to application</button>
                  </div>
                </>
              ) : (
                <div className="text-center">
                  <p className="text-sm text-slate-600">Your payment is safe. Keep this page open while the confirmation completes.</p>
                  {timedOut || error ? <button type="button" onClick={() => { setTimedOut(false); setError(""); void load(); }} className="mt-5 min-h-11 rounded-full bg-primary-blue px-6 text-sm font-semibold text-white hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-blue">Check again</button> : <div className="mx-auto mt-5 h-1.5 max-w-xs overflow-hidden rounded-full bg-slate-100"><div className="h-full w-2/3 animate-pulse rounded-full bg-primary-blue" /></div>}
                </div>
              )}
            </div>
          </section>
        </div>
      </Container>
    </main>
  );
};

export default AiVisaPaymentSuccess;
