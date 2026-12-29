import { createRoot } from "react-dom/client";
import AdaptiveReviewDemo from "./AdaptiveReviewDemo";
import "./review.css";

const root = document.getElementById("root");
if (!root) throw new Error("Prévia indisponível.");
createRoot(root).render(<AdaptiveReviewDemo />);
