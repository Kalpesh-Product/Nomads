import { useLocation, useNavigate } from "react-router-dom";

// Sends the user to login and brings them back to the current page afterwards.
export default function useLoginRedirect() {
  const navigate = useNavigate();
  const { pathname, search, state } = useLocation();

  return () =>
    navigate("/login", {
      // Listing and detail pages read their content/breadcrumbs from route state.
      state: { redirectTo: `${pathname}${search}`, redirectState: state },
    });
}
