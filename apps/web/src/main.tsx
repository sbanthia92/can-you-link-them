import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { readAdmin } from "./admin";
import { App } from "./App";
import "./styles.css";

const admin = readAdmin(location.search, localStorage);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App admin={admin} />
  </StrictMode>,
);
