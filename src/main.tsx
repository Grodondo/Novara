import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/literata";
import "@fontsource-variable/source-sans-3";
import "@fontsource-variable/eb-garamond";
import "@fontsource-variable/lora";
import "@fontsource-variable/crimson-pro";
import "@fontsource-variable/merriweather";
import "@fontsource-variable/cormorant";
import "@fontsource-variable/inter";
import "@fontsource-variable/open-sans";
import "@fontsource-variable/playfair-display";
import "@fontsource/libre-baskerville/400.css";
import "@fontsource/libre-baskerville/400-italic.css";
import "@fontsource/libre-baskerville/700.css";
import "@fontsource/courier-prime/400.css";
import "@fontsource/courier-prime/400-italic.css";
import "@fontsource/courier-prime/700.css";
import "@fontsource/special-elite/400.css";
import "@fontsource/caveat/400.css";
import "@fontsource/caveat/700.css";
import "./styles.css";
import { initLanguage } from "./i18n";

// The language is picked before the app is loaded, so labels defined at the top of a module come out translated too.
void initLanguage().then(async () => {
  const { default: App } = await import("./App");
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
