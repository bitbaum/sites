/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  // The font route reads the face files from @bitbaum/design-tokens at run
  // time; standalone tracing would otherwise leave them out of the build.
  outputFileTracingIncludes: {
    '/_sites/fonts/[...file]': ['./node_modules/@bitbaum/design-tokens/fonts/**/*'],
  },
};

export default nextConfig;
