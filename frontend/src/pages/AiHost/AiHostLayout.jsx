import { Outlet, useLocation, useNavigate } from "react-router-dom";
// import Footer from "../components/Footer";
// import { Toaster } from "react-hot-toast";
import { useEffect, useRef, useState } from "react";
import AiSidebar from "./AiHostSidebar";
import AiHostFooter from "./AiHostFooter";
import AiHostHeader from "./AiHostHeader";
import BackToTopButton from "../../components/BackToTopButton";
import AiStickyBackBreadcrumb from "../../components/AiStickyBackBreadcrumb";

const NOMAD_ALIGNED_INFO_PATHS = new Set([
    "/about",
    "/contact",
    "/privacy",
    "/terms-and-conditions",
    "/faq",
    "/content-use-removal",
]);

const AiHostLayout = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const contentRef = useRef(null);
    const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
    const isNomadAlignedInfoPage = NOMAD_ALIGNED_INFO_PATHS.has(
        location.pathname,
    );

    useEffect(() => {
        if (location.state?.preserveScroll) return;
        if (contentRef.current) {
            contentRef.current.scrollTo({ behavior: "auto", top: 0 });
        }
    }, [location.pathname, location.search, location.state]);

    useEffect(() => {
        setIsMobileSidebarOpen(false);
    }, [location.pathname, location.search]);

    return (
        <div className="flex h-screen bg-white">
            <div className="hidden sm:block">
                <AiSidebar />
            </div>

            {isMobileSidebarOpen && (
                <div
                    className="fixed inset-0 z-[2100] bg-black/35 sm:hidden"
                    onClick={() => setIsMobileSidebarOpen(false)}
                    aria-hidden="true"
                >
                    <AiSidebar
                        isMobileOverlay
                        onClose={() => setIsMobileSidebarOpen(false)}
                    />
                </div>
            )}

            <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
                <div className="sticky top-0 z-50 w-full">
                    <AiHostHeader
                        onMobileSidebarToggle={() => setIsMobileSidebarOpen(true)}
                    />
                </div>

                {isNomadAlignedInfoPage && (
                    <div className="w-full bg-white">
                        <div className="px-1 md:px-20">
                            <div className="min-w-[75%] max-w-[80rem] lg:max-w-[80rem] mx-0 lg:mx-auto px-1 sm:px-6 lg:px-0">
                                <AiStickyBackBreadcrumb
                                    onBack={() => navigate("/")}
                                    className="!px-0"
                                    sticky={false}
                                />
                            </div>
                        </div>
                    </div>
                )}

                <div
                    ref={contentRef}
                    className="flex-1 overflow-auto custom-scrollbar-hide"
                >
                    <div
                        className={
                            isNomadAlignedInfoPage
                                ? "px-1 md:px-6 lg:px-6 xl:px-10 2xl:px-12 min-h-[calc(100vh-100px)]"
                                : "px-1 md:px-6 lg:px-10 xl:px-24 min-h-[calc(100vh-100px)]"
                        }
                    >
                        <Outlet />
                    </div>
                    {/* <Toaster /> */}
                    {(location.pathname !== "/verticals" ||
                        window.innerWidth >= 1024) && <AiHostFooter />}
                </div>
                <BackToTopButton scrollContainerRef={contentRef} />
            </div>
        </div>
    );
};

export default AiHostLayout;
