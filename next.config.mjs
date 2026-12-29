/** @type {import('next').NextConfig} */
const nextConfig = {
  // Files the server reads by name while it runs: they have to travel with the code to Vercel.
  outputFileTracingIncludes: {
    "/api/**": ["./config/**/*", "./Identity_objects_gallery/**/*", "./mechanisms/{objects,components,layers,lines,open}/**/*"],
  },
  // Participants' data never does.
  outputFileTracingExcludes: {
    "/**": ["./data/**/*", "./exports/**/*"],
  },
};
export default nextConfig;
