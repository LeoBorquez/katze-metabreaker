/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  output: 'export', // produces apps/web/out/, which GitHub Pages serves
  trailingSlash: true,
  // A project page lives at <user>.github.io/<repo>, so links need the repo name in front.
  basePath: process.env.PAGES_BASE_PATH || '',
  // Plain <img> tags don't get basePath added for them.
  env: { BASE_PATH: process.env.PAGES_BASE_PATH || '' },
};

module.exports = nextConfig;
