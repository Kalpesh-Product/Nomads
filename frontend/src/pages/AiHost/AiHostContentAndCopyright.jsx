import React from "react";
import { useNavigate } from "react-router-dom";
import blueUnderline from "../../assets/blue_underline.png";
import { HiOutlineArrowLeft } from "react-icons/hi";

const AiHostContentAndCopyright = () => {
    const navigate = useNavigate();

    const onBack = () => navigate("/");

    const sections = [
        {
            title: "Last Updated: 27th October 2025",
            content: (
                <>
                    <p>
                        Welcome to WoNo Platform (“WoNo”, “we”, “our”, or “us”). This{" "}
                        <b>Content and Copyright Policy</b> outlines how content is used,
                        credited, and protected across our platform.
                    </p>
                </>
            ),
        },
        {
            title: "1. Informational Purpose Only",
            content: (
                <>
                    <p>
                        WoNo is a nomad services and informational platform that aggregates
                        and presents publicly available information about coworking spaces,
                        coliving options, serviced apartments, working cafés, and related
                        lifestyle or travel services.
                    </p>
                    <p className="mt-2">
                        All such information, including images, brand names, or
                        descriptions, is shared solely for informational and reference
                        purposes to help users discover and compare global nomad-friendly
                        services.
                    </p>
                </>
            ),
        },
        {
            title: "2. No Ownership or Endorsement",
            content: (
                <>
                    <p>
                        WoNo does not claim ownership of any third-party logos, images,
                        descriptions, or business information displayed on the platform. All
                        trademarks, brand names, and intellectual property remain the
                        exclusive property of their respective owners.
                    </p>
                    <p className="mt-2">
                        The inclusion of third-party information does not imply endorsement,
                        partnership, or affiliation unless explicitly stated.
                    </p>
                </>
            ),
        },
        {
            title: "3. Non-Commercial Use",
            content: (
                <>
                    <p>
                        The content featured from other websites and platforms is not used
                        for direct monetization, resale, or advertising gain. WoNo’s purpose
                        is to inform and connect digital nomads and remote professionals by
                        curating publicly available data in a transparent, good-faith
                        manner.
                    </p>
                </>
            ),
        },
        {
            title: "4. Source Attribution",
            content: (
                <>
                    <p>
                        Wherever possible, original sources are credited or linked back to
                        the respective websites or platforms. If any content owner believes
                        that their material has been used inappropriately or without proper
                        attribution, they may contact us at{" "}
                        <a href="mailto:response@wono.co" className="text-primary-blue ">
                            response@wono.co
                        </a>
                        , and we will promptly review and remove or modify the content.
                    </p>
                </>
            ),
        },
        {
            title: "5. Limitation of Liability",
            content: (
                <>
                    <p>
                        WoNo and its team assume no responsibility or liability for any
                        errors, omissions, or reliance placed on the information displayed.
                        Users are advised to verify details directly with the respective
                        service providers or businesses before making any decisions or
                        bookings.
                    </p>
                </>
            ),
        },
        {
            title: "6. Consent",
            content: (
                <>
                    <p>
                        By using the WoNo platform, users acknowledge and agree to this
                        disclaimer and the purpose for which the information is provided.
                    </p>
                    <p className="mt-3">
                        Please click here to read the{" "}
                        <span
                            className="text-primary-blue font-bold cursor-pointer"
                            onClick={() => navigate("/content-use-removal")}
                        >
                            Content Use & Removal Policy.
                        </span>{" "}
                    </p>
                </>
            ),
        },
    ];

    return (
        <>
            <div className="sticky top-0 z-[100] w-[calc(100%+0.5rem)] -mx-1 bg-white py-3 shadow-none md:w-[calc(100%+3rem)] md:-mx-6 lg:w-[calc(100%+5rem)] lg:-mx-10 xl:w-[calc(100%+12rem)] xl:-mx-24">
                <div className="px-3 md:px-8 lg:px-10 xl:px-12 2xl:px-14">
                    <button
                        type="button"
                        onClick={onBack}
                        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-sky-500 bg-white text-sky-500"
                        aria-label="Go back to search results"
                    >
                        <HiOutlineArrowLeft size={18} />
                    </button>
                </div>
            </div>

            <div className="flex flex-col gap-10 px-6 md:px-12 lg:px-28 pb-8 md:pb-12 pt-12 text-[#364D59]">
                {/* Header */}
                <div className="flex flex-col items-center relative font-comic uppercase font-bold text-secondary-dark text-2xl md:text-4xl lg:text-5xl leading-tight">
                    <div className="relative inline-block text-center">
                        <h3>Content and Copyright Policy</h3>
                        <img
                            src={blueUnderline}
                            alt=""
                            className="absolute top-full left-1/2 -translate-x-1/2 w-full h-[40%]"
                        />
                    </div>
                </div>

                {/* Sections */}
                <div className="space-y-8">
                    {sections.map((section, i) => (
                        <div key={i}>
                            <div className="flex flex-col gap-4 font-sans p-2">
                                <h4 className="font-sans text-lg md:text-xl lg:text-2xl font-semibold">
                                    {section.title}
                                </h4>
                                <p className="text-content">{section.content}</p>
                            </div>
                            {i < sections.length - 1 && <hr className="border-gray-300" />}
                        </div>
                    ))}
                </div>
            </div>
        </>
    );
};

export default AiHostContentAndCopyright;
