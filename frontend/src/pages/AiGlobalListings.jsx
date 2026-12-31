import { lazy, Suspense, useLayoutEffect, useRef } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { destroyActiveGuide } from "../utils/driverGuide";
import {
  resolveDestinationSearch,
  resolveDestinationState,
} from "../utils/destinationAliases";

const AiGlobalListingsMap = lazy(() => import("./AiGlobalListingsMap"));
const AiGlobalListingsList = lazy(() => import("./AiGlobalListingsList"));

const AiGlobalListings = () => {
  const { pathname, search, state } = useLocation();
  const resolvedSearch = resolveDestinationSearch(search);
  const params = new URLSearchParams(search);
  const view = params.get("view");
  const previousViewRef = useRef(view);

  useLayoutEffect(() => {
    if (previousViewRef.current !== view) {
      destroyActiveGuide();
      previousViewRef.current = view;
    }
  }, [view]);

  if (resolvedSearch) {
    return (
      <Navigate
        to={{ pathname, search: resolvedSearch }}
        state={resolveDestinationState(state, resolvedSearch)}
        replace
      />
    );
  }

  return (
    // <div className="pt-4 lg:pt-6">
    <div className="">
      <Suspense fallback={null}>
        {view === "map" ? <AiGlobalListingsMap /> : <AiGlobalListingsList />}
      </Suspense>
    </div>
  );
};

export default AiGlobalListings;
