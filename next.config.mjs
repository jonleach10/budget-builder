/** @type {import('next').NextConfig} */
const nextConfig = {
  // Development only. The sandbox's browser opens this machine by its number,
  // and Next would refuse its scripts to any address but `localhost`.
  allowedDevOrigins: ["127.0.0.1"],
  logging: {
    // Next prints server action arguments in dev, and those can hold row data.
    serverFunctions: false,
  },
  experimental: {
    agentUpgrade: "security",
    staleTimes: {
      // Keeps a visited screen in the browser for 60 seconds, so Back, a
      // revisit or a tab switch shows it at once instead of reading it all
      // again. Every server action calls revalidatePath, and in Next 16 any
      // revalidatePath in an action clears this whole cache, so a write here
      // never leaves a stale screen. Only a change made in another tab or on
      // another device can show up to 60 seconds late. Accounts is kept too:
      // only its bare address follows the last-account cookie, and links in the
      // app name the account instead (accountsHref).
      dynamic: 60,
      // How long a page fetched ahead (a hover on a sidebar link or a month
      // arrow) is kept, and how long a visited page can fill such a fetch.
      // Next's default is 5 minutes; 60 seconds means a page fetched ahead is
      // never older than a visited one.
      static: 60,
    },
  },
};

export default nextConfig;
