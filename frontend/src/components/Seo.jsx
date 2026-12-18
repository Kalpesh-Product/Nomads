import { Helmet } from "@dr.pogodin/react-helmet";
import { useLocation } from "react-router-dom";

import { getSeoDetailsByPath } from "../constants/seoDetails";

const Seo = ({ path, fallbackPath, image, details, jsonLd }) => {
  const location = useLocation();
  const lookupPath = path || `${location.pathname}${location.search}`;
  const seo = details || getSeoDetailsByPath(lookupPath, fallbackPath);

  if (!seo) return null;

  const jsonLdList = jsonLd ? (Array.isArray(jsonLd) ? jsonLd : [jsonLd]) : [];

  return (
    <Helmet>
      <title>{seo.title}</title>
      <meta name="description" content={seo.description} />
      <meta name="keywords" content={seo.keywords} />
      <meta property="og:title" content={seo.title} />
      <meta property="og:description" content={seo.description} />
      {image ? <meta property="og:image" content={image} /> : null}
      <meta property="og:type" content="website" />
      <link rel="canonical" href={seo.link} />
      {jsonLdList.map((schema, index) => (
        <script key={index} type="application/ld+json">
          {JSON.stringify(schema)}
        </script>
      ))}
    </Helmet>
  );
};

export default Seo;
