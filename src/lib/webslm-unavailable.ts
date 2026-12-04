// llm-connect imports its optional peer `webslm/ai-sdk` on demand, for models
// that run in the page. This app does not offer them and does not install
// webslm, so next.config.js points that import here: Turbopack refuses an
// import it cannot resolve, even one that never runs. The names llm-connect
// imports are declared so the bundle builds; loading this module throws.

const unavailable = (): never => {
  throw new Error("webslm is not part of this app");
};

export const webslm = unavailable;
export const createWebslm = unavailable;

unavailable();
