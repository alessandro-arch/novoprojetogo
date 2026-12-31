import { Helmet } from "react-helmet-async";
import { useLocation } from "react-router-dom";
// Helmet owns the static homepage canonical (data-rh) and deduplicates existing page Seo links.
export default function RouteCanonical() {
  const { pathname } = useLocation();
  return <Helmet><link rel="canonical" href={`https://projetogo.innovago.app${pathname}`} /></Helmet>;
}
