/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: [
    "cricengine",
    "@cricket-scorer/auction-core",
    "@cricket-scorer/shared",
  ],
  webpack(config) {
    config.resolve.extensionAlias = {
      ...(config.resolve.extensionAlias ?? {}),
      ".js": [".ts", ".tsx", ".js"],
      ".jsx": [".tsx", ".jsx"],
    };
    return config;
  },
};

export default nextConfig;
