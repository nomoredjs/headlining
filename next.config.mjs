/** @type {import('next').NextConfig} */
const nextConfig = {
  // Stops `next dev` writing an AGENTS.md into the repo.
  agentRules: false,
  // The bundled JSON snapshot is read with fs at request time, so it has to be
  // traced into the serverless bundle explicitly.
  outputFileTracingIncludes: { "/**": ["./data/snapshot/**/*"] },
};

export default nextConfig;
