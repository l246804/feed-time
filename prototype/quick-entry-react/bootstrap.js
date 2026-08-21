import React from "https://esm.sh/react@19.2.8?dev";
import { createRoot } from "https://esm.sh/react-dom@19.2.8/client?dev";

window.React = React;
window.ReactDOM = { createRoot };

await import("./app.js");
