import Lost, { generateMetadata as lostHead } from "../not-found";

// An address that does not exist. It draws the "not found" page itself: with notFound() Next.js sends this address without our layout and without its language.
// proxy.ts gives it the 404
export const generateMetadata = async () => ({ ...(await lostHead()), robots: { index: false } });
export default Lost;
