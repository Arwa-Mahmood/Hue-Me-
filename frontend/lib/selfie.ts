// The selfie from Analyse, kept in this tab's memory so Try on can use it without asking again.
// Never sent anywhere new or saved: it's gone when the tab is closed, the page is reloaded or the
// user logs out (clearSession).
let selfie: File | null = null;

export const getSelfie = () => selfie;
export const setSelfie = (file: File | null) => { selfie = file; };
